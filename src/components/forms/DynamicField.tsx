"use client";

import { FormField } from "@/types/doctypes.types";
import { useState, useEffect, useId, useRef, useMemo, useCallback } from "react";
import { ChevronDown, X, Check, Eye, EyeOff, Search, Plus, Loader2 } from "lucide-react";
import axios from "axios";
import { parseBackendError } from "@/utils/error.utils";
import { DatePicker, parseDate } from "@/components/ui/date-picker";

interface Props {
  field: FormField;
  value: any;
  onChange: (name: string, value: any) => void;
  error?: string;
}

// Simple Button component
const Button = ({ children, onClick, disabled, className, variant, ...props }: any) => {
  const baseClasses = "px-4 py-2 text-sm rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-accent";
  const variantClasses = variant === "outline"
    ? "border border-slate-200 hover:bg-slate-50"
    : "bg-accent text-white hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${baseClasses} ${variantClasses} ${className || ''}`}
      {...props}
    >
      {children}
    </button>
  );
};

const UNDO_MS = 7000;

/** The backend may answer a search without matches with a 404; that is an empty list, not a failure. Without a search, only "No data found" is. */
const emptyListIfNoData = (searchTxt: string) => (err: unknown) => {
  if (axios.isAxiosError(err) && err.response?.status === 404 && (searchTxt || /no (data|records?) found/i.test(String(err.response.data?.message ?? "")))) {
    return { data: { data: [] } };
  }
  throw err;
};

export default function DynamicField({ field, value, onChange, error }: Props) {
  const [options, setOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [filteredOptions, setFilteredOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customValue, setCustomValue] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastSearchRef = useRef("");
  const requestIdRef = useRef(0);
  const latestValueRef = useRef(value);
  // The search the listed options belong to; differs from searchTerm until the response arrives
  const [listedSearch, setListedSearch] = useState("");
  const listboxId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLDivElement>(null);

  // Labels of every option seen so far: selected items may be on a page that is no longer loaded
  const [knownLabels, setKnownLabels] = useState<Record<string, string>>({});
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [clearedValues, setClearedValues] = useState<string[] | null>(null);

  // Lifted hooks to prevent Rules of Hooks violations
  const [showPassword, setShowPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>("");
  const [fileError, setFileError] = useState<string>("");
  const fileErrorId = useId();

  // Memoized lookup map to avoid O(N) arrays scans on every render
  const optionsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      map.set(opt.value, opt.label);
    }
    return map;
  }, [options]);

  const isMulti = !!field.multiSelect && !!field.apiEndpoint;
  const selectedValues: string[] = field.multiSelect && Array.isArray(value) ? value : [];
  const selectedCount = selectedValues.length;
  const maxSelections = field.multiSelect ? field.maxSelections : undefined;
  const limitReached = maxSelections !== undefined && selectedCount >= maxSelections;
  const overLimit = maxSelections !== undefined && selectedCount > maxSelections;
  const isLocked = !!field.read_only || !!field.disabled;
  // The label as a lowercase plural: "skills", "career interests", "industries"
  const itemsName = field.label.trim().toLowerCase().replace(/[^aeiou]y$/, m => `${m[0]}ies`).replace(/[^s]$/, "$&s");
  const limitMessage = overLimit
    ? `You can select a maximum of ${maxSelections} ${itemsName}. Remove ${selectedCount - maxSelections} to continue.`
    : `Maximum ${maxSelections} ${itemsName} selected. Remove one to add another.`;
  const noMatches = `No matching ${itemsName} found`;
  const labelOf = (val: string) => optionsMap.get(val) || knownLabels[val] || val;

  // "Undo" is offered for a few seconds after "Clear all"
  useEffect(() => {
    if (!clearedValues) return;
    const timer = setTimeout(() => setClearedValues(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [clearedValues]);

  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  // Check if this field should have "Others" option based on the allowCustom prop
  const hasOthersOption = field.allowCustom === true;

  // Combine base classes with custom input classes
  const baseInputClasses =
    "w-full px-3 py-2 bg-white border rounded-lg " +
    "focus:ring-2 focus:ring-accent focus:border-accent " +
    "transition-all text-base sm:text-sm text-slate-900 placeholder:text-slate-400 " +
    (error ? "border-red-500" : "border-slate-200") + " " +
    (field.inputClassName || "");

  /** Closes the dropdown and drops the search with it: a response still on its way is ignored, and no error stays behind. */
  const closeDropdown = useCallback(() => {
    requestIdRef.current++;
    lastSearchRef.current = "";
    setLoading(false);
    setFetchError("");
    setIsOpen(false);
    setSearchTerm("");
    setShowSelectedOnly(false);
    setShowCustomInput(false);
    setCustomValue("");
    setCustomError(null);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) closeDropdown();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, closeDropdown]);

  // Removed automatic fetch effects to strictly call API only on click

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen && searchInputRef.current && !showCustomInput) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
    if (showCustomInput && customInputRef.current) {
      setTimeout(() => {
        customInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen, showCustomInput, fetchError]);

  // Filter options based on search term or fetch paginated results from API
  useEffect(() => {
    if (!field.apiEndpoint) {
      if (options.length > 0) {
        const searchLower = searchTerm.toLowerCase();
        const filtered = options.filter(option =>
          option.label && option.label.toLowerCase().includes(searchLower)
        ).slice(0, 100);
        setFilteredOptions(filtered);
      }
      return;
    }

    if (isOpen) {
      // The selected-only list is filtered here, and going back to "All" keeps the page it was on
      if (showSelectedOnly || lastSearchRef.current === searchTerm) return;

      const delayDebounce = setTimeout(() => {
        fetchOptions(1, searchTerm);
      }, 400);

      return () => clearTimeout(delayDebounce);
    }
  }, [searchTerm, isOpen, showSelectedOnly, field.apiEndpoint]);

  const serializedParams = JSON.stringify(field.apiParams);
  // Another endpoint or parent value: drop the old list together with its error and any request still running
  useEffect(() => {
    closeDropdown();
    setListedSearch("");
    setOptions([]);
    setFilteredOptions([]);
    setPage(1);
    setTotalPages(1);
    setHasNext(false);
    setHasPrev(false);
  }, [serializedParams, field.apiEndpoint, closeDropdown]);

  // Removed initial country fetch

  const fetchOptions = async (pageNum = 1, searchTxt = "") => {
    if (!field.apiEndpoint) return;
    // Without a doctype the backend can only refuse: the parent field isn't chosen yet
    if (field.apiEndpoint.includes('master.get_master_data') && !field.apiParams?.doctype) {
      setListedSearch(searchTxt);
      return;
    }

    const requestId = ++requestIdRef.current;
    lastSearchRef.current = searchTxt;
    setLoading(true);
    setFetchError("");
    try {
      let response;
      let responseData;

      if (field.apiEndpoint.includes('frappe.client.get_list')) {
        response = await axios.get(field.apiEndpoint, {
          params: {
            ...(field.apiParams || {}),
            page: pageNum,
            page_size: 20,
            search: searchTxt
          },
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          }
        }).catch(emptyListIfNoData(searchTxt));
        responseData = response.data;
      }
      else if (field.apiEndpoint.includes('master.get_master_data')) {
        const requestedPageSize = Number(field.apiParams?.page_size) || 50;
        const body = {
          ...(field.apiParams || {}),
          search: searchTxt,
          page: pageNum,
          page_size: requestedPageSize
        };
        response = await axios.post(field.apiEndpoint, body, {
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          }
        }).catch(emptyListIfNoData(searchTxt));
        responseData = response.data;
      }
      else if (field.apiEndpoint.includes('student.masters.get_semester')) {
        response = await axios.get(field.apiEndpoint, { params: field.apiParams }).catch(emptyListIfNoData(searchTxt));
        responseData = response.data;
      }
      else {
        response = await axios.get(field.apiEndpoint, {
          params: {
            ...(field.apiParams || {}),
            page: pageNum,
            page_size: 20,
            search: searchTxt
          }
        }).catch(emptyListIfNoData(searchTxt));
        responseData = response.data;
      }

      // A newer search was started while this one was loading
      if (requestId !== requestIdRef.current) return;

      let list: unknown[] | null = null;
      let nextFlag = false;
      let prevFlag = false;
      let totalPgs = 1;

      if (responseData) {
        if (responseData.pagination) {
          list = responseData.data || [];
          nextFlag = responseData.pagination.has_next === true;
          prevFlag = responseData.pagination.has_prev === true;
          const totalCount = responseData.pagination.total_count || 0;
          const pageSize = responseData.pagination.page_size || 20;
          totalPgs = Math.ceil(totalCount / pageSize) || 1;
        } else if (responseData.data && responseData.data.pagination) {
          list = responseData.data.data || [];
          const pag = responseData.data.pagination;
          nextFlag = pag.has_next === true;
          prevFlag = pag.has_prev === true;
          const totalCount = pag.total_count || 0;
          const pageSize = pag.page_size || 20;
          totalPgs = Math.ceil(totalCount / pageSize) || 1;
        } else if (responseData.message && responseData.message.pagination) {
          list = responseData.message.data || [];
          const pag = responseData.message.pagination;
          nextFlag = pag.has_next === true;
          prevFlag = pag.has_prev === true;
          const totalCount = pag.total_count || 0;
          const pageSize = pag.page_size || 20;
          totalPgs = Math.ceil(totalCount / pageSize) || 1;
        } else {
          if (Array.isArray(responseData)) {
            list = responseData;
          } else if (responseData.data && Array.isArray(responseData.data)) {
            list = responseData.data;
          } else if (responseData.data?.data && Array.isArray(responseData.data.data)) {
            list = responseData.data.data;
          } else if (responseData.message && Array.isArray(responseData.message)) {
            list = responseData.message;
          } else if (responseData.message?.data && Array.isArray(responseData.message.data)) {
            list = responseData.message.data;
          } else if (responseData.message?.message && Array.isArray(responseData.message.message)) {
            list = responseData.message.message;
          }
        }
      }

      const data = list ?? [];
      let mappedOptions: Array<{ value: string; label: string }> = [];
      if (field.mapOptions) {
        // The raw response is only for shapes not recognised above; an empty list stays a list
        mappedOptions = field.mapOptions(list ?? responseData);
      } else if (data.length > 0) {
        mappedOptions = data.map((item: any) => ({
          value: item.name || item.department_name || item.branch_name || item.value || item,
          label: item.label || item.department_name || item.branch_name || item.name || item.value || item
        }));
      }

      setOptions(mappedOptions);
      setFilteredOptions(mappedOptions);
      setKnownLabels(prev => ({
        ...prev,
        ...Object.fromEntries(mappedOptions.map((opt: { value: string; label: string }) => [opt.value, opt.label]))
      }));
      setListedSearch(searchTxt);
      setHasNext(nextFlag || data.length === 20);
      setHasPrev(prevFlag || pageNum > 1);
      setTotalPages(totalPgs);
      setPage(pageNum);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      console.error(`Error fetching ${field.label}:`, err);
      const msg = err?.response?.data?.message || err?.message || `Failed to load ${field.fieldname}`;
      setFetchError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  const handleDropdownClick = () => {
    if (field.read_only || field.disabled) return;

    // After a failed load a click tries again instead of closing
    if (isOpen && !fetchError) {
      closeDropdown();
      return;
    }

    setSearchTerm("");
    setIsOpen(true);
    // The country list is kept once loaded, unless it was narrowed by a search
    if (field.fieldname !== "country" || options.length === 0 || listedSearch !== "") {
      fetchOptions(1, '');
    }
  };

  const handleRetry = () => {
    setFetchError("");
    fetchOptions(1, searchTerm);
  };

  const handleSingleSelect = (selectedValue: string) => {
    onChange(field.fieldname, selectedValue);
    closeDropdown();
  };

  const handleMultiSelect = (selectedValue: string, e: React.SyntheticEvent) => {
    e.stopPropagation();
    const currentValues = Array.isArray(value) ? value : [];
    let newValues: string[];

    if (currentValues.includes(selectedValue)) {
      newValues = currentValues.filter(v => v !== selectedValue);
    } else {
      if (limitReached) return;
      newValues = [...currentValues, selectedValue];
      setClearedValues(null);
    }

    onChange(field.fieldname, newValues);
    // Keep dropdown open for multi-select
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLocked || selectedCount === 0) return;
    setClearedValues(selectedValues);
    onChange(field.fieldname, []);
    searchInputRef.current?.focus();
  };

  const handleUndoClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!clearedValues) return;
    onChange(field.fieldname, clearedValues);
    setClearedValues(null);
    searchInputRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    // Keys pressed on the remove buttons inside the trigger are theirs
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " " || (e.key === "ArrowDown" && !isOpen)) {
      e.preventDefault();
      handleDropdownClick();
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !showCustomInput) {
      e.stopPropagation();
      closeDropdown();
      triggerRef.current?.focus();
    } else if (e.key === "ArrowDown" && e.target === searchInputRef.current) {
      e.preventDefault();
      dropdownRef.current?.querySelector<HTMLElement>('[role="option"]')?.focus();
    } else if (e.key === "Enter" && e.target === searchInputRef.current) {
      e.preventDefault(); // searching must not submit the form
    }
  };

  const handleOptionKeyDown = (optionValue: string, e: React.KeyboardEvent<HTMLElement>) => {
    const row = e.currentTarget;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!field.multiSelect) {
        handleSingleSelect(optionValue);
        triggerRef.current?.focus();
        return;
      }
      // Deselecting removes the row from the selected-only list, so move on first
      if (showSelectedOnly) ((row.nextElementSibling ?? row.previousElementSibling ?? searchInputRef.current) as HTMLElement | null)?.focus();
      handleMultiSelect(optionValue, e);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      (row.nextElementSibling as HTMLElement | null)?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      ((row.previousElementSibling ?? searchInputRef.current) as HTMLElement | null)?.focus();
    }
  };

  /** Selects the text as a custom value, creating it on the server first if needed. Returns whether it worked. */
  const handleAddCustomValue = async (text = customValue) => {
    const typed = text.trim();
    if (!typed) return false;

    // An option that only differs in upper/lower case is the same one
    const existing = options.find(opt => String(opt.label).toLowerCase() === typed.toLowerCase())?.value
      ?? selectedValues.find(val => labelOf(val).toLowerCase() === typed.toLowerCase());
    const customOptionValue = existing ?? typed;

    // Checked before the value is created on the server
    if (limitReached && !selectedValues.includes(customOptionValue)) {
      setCustomError(limitMessage);
      return false;
    }

    setCustomError(null);
    if (existing === undefined) {
      if (field.onCreateCustomValue) {
        try {
          setLoading(true);
          await field.onCreateCustomValue(customOptionValue);
        } catch (err) {
          console.error("Failed to create custom value:", err);
          setCustomError(parseBackendError(err));
          return false;
        } finally {
          setLoading(false);
        }
      }

      const newOption = { value: customOptionValue, label: customOptionValue };
      setOptions(prev => [...prev, newOption]);
      setFilteredOptions(prev => [...prev, newOption]);
    }

    if (field.multiSelect) {
      // The selection may have changed while the value was being created
      const currentValues: string[] = Array.isArray(latestValueRef.current) ? latestValueRef.current : [];
      if (!currentValues.includes(customOptionValue)) {
        setClearedValues(null);
        onChange(field.fieldname, [...currentValues, customOptionValue]);
      }
    } else {
      onChange(field.fieldname, customOptionValue);
    }

    setCustomValue("");
    setShowCustomInput(false);
    return true;
  };

  /** Adds the search text itself when nothing matches it. */
  const handleAddTypedValue = async () => {
    searchInputRef.current?.focus();
    if (!(await handleAddCustomValue(searchTerm))) return;
    setSearchTerm("");
    if (!field.multiSelect) closeDropdown();
  };

  const handleCustomInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustomValue();
    } else if (e.key === 'Escape') {
      setShowCustomInput(false);
      setCustomValue("");
    }
  };

  const removeSelectedItem = (itemToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (Array.isArray(value)) {
      const newValues = value.filter(v => v !== itemToRemove);
      onChange(field.fieldname, newValues);
    }
  };

  const isSelected = (optionValue: string) => {
    if (field.multiSelect) {
      return Array.isArray(value) && value.includes(optionValue);
    }
    return value === optionValue;
  };

  const getSelectedLabels = () => {
    if (!Array.isArray(value) || value.length === 0) return null;
    return value.map(val => ({
      value: val,
      label: labelOf(val)
    }));
  };

  const getSelectedLabel = () => {
    if (!value) return field.placeholder || `Select ${field.label}`;
    // If we have a value but options aren't loaded yet, show the value itself
    // This allows pre-filled data to be visible without triggering an API call
    return optionsMap.get(value) || knownLabels[value] || (value === field.fallbackOption?.value ? field.fallbackOption?.label : value);
  };

  const highlightMatch = (text: string, search: string) => {
    if (!search) return text;
    const parts = text.split(new RegExp(`(${search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === search.toLowerCase() ?
            <span key={i} className="bg-yellow-200 font-medium">{part}</span> :
            <span key={i}>{part}</span>
        )}
      </span>
    );
  };

  if (field.hidden) return null;

  const selectedSearch = searchTerm.trim().toLowerCase();
  const visibleOptions = showSelectedOnly
    ? selectedValues
      .map(val => ({ value: val, label: labelOf(val) }))
      .filter(opt => String(opt.label).toLowerCase().includes(selectedSearch))
    : field.fallbackOption && filteredOptions.length > 0 && !filteredOptions.some(opt => opt.value === field.fallbackOption?.value)
      ? [...filteredOptions, field.fallbackOption]
      : filteredOptions;
  const typedSearch = searchTerm.trim();
  // Don't report "no matches" for a search that hasn't been sent yet
  const listLoading = !showSelectedOnly && (loading || (filteredOptions.length === 0 && searchTerm !== listedSearch));
  const noResults = !showSelectedOnly && !listLoading && filteredOptions.length === 0;
  const offerTypedValue = hasOthersOption && noResults && typedSearch !== "";

  const undoBanner = clearedValues && selectedCount === 0 && (
    <div
      role="status"
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-1.5 bg-slate-800 px-3 py-2 text-xs text-white ${isOpen ? "" : "mt-1 rounded-md"}`}
    >
      <span>Cleared {clearedValues.length} {clearedValues.length === 1 ? "selection" : itemsName}</span>
      <span aria-hidden>·</span>
      <button type="button" onClick={handleUndoClear} className="rounded font-semibold underline underline-offset-2 hover:no-underline focus:outline-none focus:ring-2 focus:ring-white">
        Undo
      </button>
    </div>
  );

  const renderField = () => {
    // API Dropdown (Single or Multi select) with search
    if (field.apiEndpoint) {
      return (
        <div className="relative" ref={dropdownRef}>
          {/* Dropdown trigger */}
          <div
            ref={triggerRef}
            role="combobox"
            aria-label={field.label}
            aria-haspopup="listbox"
            aria-controls={listboxId}
            aria-describedby={field.description ? descriptionId : undefined}
            aria-expanded={isOpen}
            aria-disabled={isLocked}
            tabIndex={isLocked ? -1 : 0}
            onKeyDown={handleTriggerKeyDown}
            onClick={!field.disabled ? handleDropdownClick : undefined}
            className={`w-full min-h-10 px-3 py-2 rounded-md border ${error ? "border-red-500" : fetchError ? "border-red-500" : "border-slate-200"
              } bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent cursor-pointer flex flex-wrap items-center gap-1 relative hover:border-slate-300 transition-colors ${field.read_only || field.disabled ? "bg-slate-50 cursor-not-allowed opacity-60" : ""
              } ${field.inputClassName || ""}`}
          >
            {field.multiSelect && Array.isArray(value) && value.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 flex-1">
                {getSelectedLabels()?.map((selected) => (
                  <span
                    key={selected.value}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-accent/10 text-accent rounded-md text-xs font-medium"
                  >
                    {selected.label}
                    <button
                      type="button"
                      aria-label={`Remove ${selected.label}`}
                      onClick={(e) => removeSelectedItem(selected.value, e)}
                      className="hover:text-accent-foreground focus:outline-none"
                      disabled={field.read_only}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <span className={`flex-1 truncate ${!value && !field.multiSelect ? "text-slate-400" : ""}`}>
                {fetchError ? "Failed to load" : field.multiSelect ? field.placeholder || "Select options" : getSelectedLabel()}
              </span>
            )}
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />
          </div>

          {/* Dropdown menu with search and "Others" option */}
          {isOpen && !fetchError && (
            <div onKeyDown={handleMenuKeyDown} className="absolute z-[100] mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
              {!showCustomInput ? (
                <>
                  {/* Search input */}
                  <div className="p-2 border-b border-slate-200">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchTerm}
                        onChange={(e) => {
                          setSearchTerm(e.target.value);
                          setCustomError(null);
                        }}
                        placeholder="Search..."
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>

                    {isMulti && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                        <div role="group" aria-label="Show" className="inline-flex rounded-full bg-slate-100 p-0.5 text-xs font-semibold">
                          {[false, true].map((selectedOnly) => (
                            <button
                              key={String(selectedOnly)}
                              type="button"
                              aria-pressed={showSelectedOnly === selectedOnly}
                              onClick={() => setShowSelectedOnly(selectedOnly)}
                              className={`rounded-full px-3 py-1 transition-colors focus:outline-none focus:ring-2 focus:ring-accent ${showSelectedOnly === selectedOnly ? "bg-white text-accent shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                            >
                              {selectedOnly ? `Selected (${selectedCount})` : "All"}
                            </button>
                          ))}
                        </div>
                        {selectedCount > 0 && !isLocked && (
                          <button
                            type="button"
                            onClick={handleClearAll}
                            className="rounded px-2 py-1 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400"
                          >
                            Clear all
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {limitReached && (
                    <p role="status" className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                      {limitMessage}
                    </p>
                  )}
                  {undoBanner}

                  {/* Options list */}
                  <div className="max-h-60 overflow-y-auto">
                    {listLoading ? (
                      <div className="p-3 text-sm text-slate-400 text-center flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-accent" />
                        <span>Loading...</span>
                      </div>
                    ) : visibleOptions.length === 0 ? (
                      <div className="p-3 text-sm text-slate-500 text-center" onClick={(e) => e.stopPropagation()}>
                        <p role="status" className="break-words">
                          {showSelectedOnly && selectedCount === 0
                            ? "Nothing selected yet"
                            : typedSearch ? noMatches : "No data found"}
                        </p>
                        {noResults && field.fallbackOption && (
                          <button
                            type="button"
                            onClick={() => handleSingleSelect(field.fallbackOption!.value)}
                            className="mt-2 rounded px-2 py-1 font-medium text-accent hover:underline focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            {field.fallbackOption.prompt}
                          </button>
                        )}
                        {offerTypedValue && (
                          <button
                            type="button"
                            disabled={limitReached}
                            onClick={handleAddTypedValue}
                            className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded px-2 py-1 font-medium text-accent hover:bg-accent/5 focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
                          >
                            <Plus className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 break-words">Add &quot;{typedSearch}&quot;</span>
                          </button>
                        )}
                        {offerTypedValue && customError && (
                          <p role="alert" className="mt-2 text-xs font-medium text-red-500">{customError}</p>
                        )}
                      </div>
                    ) : (
                      <div id={listboxId} className="py-1" role="listbox" aria-label={field.label} aria-multiselectable={!!field.multiSelect}>
                        {visibleOptions.map((option, index) => {
                          const blocked = limitReached && !isSelected(option.value);
                          return (
                          <div
                            key={option.value || option.label || index}
                            role="option"
                            aria-selected={isSelected(option.value)}
                            aria-disabled={blocked}
                            tabIndex={-1}
                            onKeyDown={(e) => handleOptionKeyDown(option.value, e)}
                            onClick={(e) => field.multiSelect ? handleMultiSelect(option.value, e) : handleSingleSelect(option.value)}
                            className={`px-3 py-2 text-sm flex items-center gap-2 transition-colors focus:outline-none focus:bg-slate-100 ${blocked
                              ? "cursor-not-allowed text-slate-400 opacity-60"
                              : isSelected(option.value)
                                ? "cursor-pointer hover:bg-slate-50 bg-accent/5 text-accent font-medium"
                                : "cursor-pointer hover:bg-slate-50 text-slate-700"
                              }`}
                          >
                            {field.multiSelect ? (
                              <div className={`w-4 h-4 rounded border flex items-center justify-center ${isSelected(option.value)
                                ? "bg-accent border-accent"
                                : "border-slate-300"
                                }`}>
                                {isSelected(option.value) && (
                                  <Check className="w-3 h-3 text-white" />
                                )}
                              </div>
                            ) : (
                              <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${isSelected(option.value)
                                ? "border-accent"
                                : "border-slate-300"
                                }`}>
                                {isSelected(option.value) && (
                                  <div className="w-2 h-2 rounded-full bg-accent" />
                                )}
                              </div>
                            )}
                            <span className="flex-1">
                              {searchTerm ? highlightMatch(option.label, searchTerm) : option.label}
                            </span>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Pagination Controls */}
                  {field.apiEndpoint && !showSelectedOnly && !loading && !fetchError && (hasNext || hasPrev || totalPages > 1) && (
                    <div className="flex items-center justify-between p-2 border-t border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={!hasPrev || loading}
                        onClick={() => fetchOptions(page - 1, searchTerm)}
                        className={`px-2 py-1 rounded border transition-colors ${hasPrev
                          ? "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                          : "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                          }`}
                      >
                        Previous
                      </button>

                      <span>
                        Page {page} of {totalPages}
                      </span>

                      <button
                        type="button"
                        disabled={!hasNext || loading}
                        onClick={() => fetchOptions(page + 1, searchTerm)}
                        className={`px-2 py-1 rounded border transition-colors ${hasNext
                          ? "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                          : "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                          }`}
                      >
                        Next
                      </button>
                    </div>
                  )}

                  {/* "Others" option for fields that allow custom values */}
                  {hasOthersOption && !offerTypedValue && (
                    <button
                      type="button"
                      disabled={limitReached}
                      onClick={() => {
                        setCustomError(null);
                        setShowCustomInput(true);
                      }}
                      className="w-full px-3 py-2 text-sm text-left flex items-center gap-2 hover:bg-slate-50 transition-colors border-t border-slate-200 text-accent font-medium focus:outline-none focus:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:opacity-60 disabled:hover:bg-transparent"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Others (Custom Value)</span>
                    </button>
                  )}
                </>
              ) : (
                /* Custom input for "Others" */
                <div className="p-3">
                  <p className="text-sm font-medium text-slate-700 mb-2">
                    {field.customPlaceholder || "Enter custom value"}
                  </p>
                  <div className="flex gap-2">
                    <input
                      ref={customInputRef}
                      type="text"
                      value={customValue}
                      onChange={(e) => {
                        setCustomValue(e.target.value);
                        if (customError) setCustomError(null);
                      }}
                      onKeyDown={handleCustomInputKeyDown}
                      placeholder="Type here..."
                      className={`flex-1 px-3 py-2 text-sm border ${customError ? 'border-red-500' : 'border-slate-200'} rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent`}
                      autoFocus
                    />
                    <Button
                      onClick={() => handleAddCustomValue()}
                      disabled={!customValue.trim() || loading}
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add"}
                    </Button>
                    <Button
                      onClick={() => {
                        setShowCustomInput(false);
                        setCustomValue("");
                        setCustomError(null);
                      }}
                      variant="outline"
                    >
                      Cancel
                    </Button>
                  </div>
                  {customError && (
                    <p className="text-xs text-red-500 mt-2 font-medium">
                      {customError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {(!isOpen || fetchError) && undoBanner}

          {/* Loading state - COMMENTED OUT AS REQUESTED */}
          {/* {loading && (
            <p className="text-xs text-slate-400 mt-1">Loading options...</p>
          )} */}

          {/* Error and retry */}
          {fetchError && !loading && (
            <div className="mt-1">
              <p className="text-xs text-red-500 inline">{fetchError}. </p>
              <button
                type="button"
                onClick={handleRetry}
                className="text-xs text-accent underline font-medium hover:no-underline"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      );
    }

    // Regular Select field (non-API) with search
    if (field.fieldtype === "Select" && field.options && field.options.length > 0) {
      return (
        <div className="relative" ref={dropdownRef}>
          <div
            onClick={!field.disabled ? () => setIsOpen(!isOpen) : undefined}
            className={`w-full min-h-10 px-3 py-2 rounded-md border ${error ? "border-red-500" : "border-slate-200"
              } bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent cursor-pointer flex items-center justify-between hover:border-slate-300 transition-colors ${field.read_only || field.disabled ? "bg-slate-50 cursor-not-allowed opacity-60" : ""
              }`}
          >
            <span className={`flex-1 truncate ${!value ? "text-slate-400" : ""}`}>
              {value || field.placeholder || `Select ${field.label}`}
            </span>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />
          </div>

          {isOpen && (
            <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden">
              {/* Search input for regular select */}
              <div className="p-2 border-b border-slate-200">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search..."
                    className="w-full pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto">
                {field.options
                  .filter(opt => opt.toLowerCase().includes(searchTerm.toLowerCase()))
                  .map((opt) => (
                    <div
                      key={opt}
                      onClick={() => {
                        onChange(field.fieldname, opt);
                        setIsOpen(false);
                        setSearchTerm("");
                      }}
                      className={`px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 transition-colors ${value === opt ? "bg-accent/5 text-accent font-medium" : "text-slate-700"
                        }`}
                    >
                      {searchTerm ? highlightMatch(opt, searchTerm) : opt}
                    </div>
                  ))}
                {field.options.filter(opt => opt.toLowerCase().includes(searchTerm.toLowerCase())).length === 0 && (
                  <div className="p-3 text-sm text-slate-400 text-center">
                    {noMatches}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Regular field types
    switch (field.fieldtype) {
      case "Password":
        return (
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              placeholder={field.placeholder}
              value={value || ""}
              onChange={(e) => onChange(field.fieldname, e.target.value)}
              className={baseInputClasses + " pr-10"}
              disabled={field.read_only}
              required={field.required}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={`${showPassword ? "Hide" : "Show"} ${(field.label || "password").toLowerCase()}`}
              aria-pressed={showPassword}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        );

      case "Check":
        return (
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={value || false}
              onChange={(e) => onChange(field.fieldname, e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-accent focus:ring-accent"
              disabled={field.read_only}
            />
            <span className="text-sm text-slate-600">{field.label}</span>
          </div>
        );

      case "Text":
      case "Long Text":
        const wordCount = value ? value.trim().split(/\s+/).filter((w: string) => w.length > 0).length : 0;
        const minLetters = field.minLetters || 0;
        return (
          <div className="space-y-1">
            <textarea
              placeholder={field.placeholder}
              value={value || ""}
              onChange={(e) => onChange(field.fieldname, e.target.value)}
              className={`${baseInputClasses} min-h-[100px] ${field.inputClassName || ''}`}
              disabled={field.read_only}
              required={field.required}
              maxLength={field.maxLength}
            />
            {minLetters > 0 && (
              <div className="flex items-center justify-between mt-1">
                {wordCount >= minLetters ? (
                  <p className="text-xs text-emerald-600 font-medium">
                    ✓ Minimum reached — feel free to write more!
                  </p>
                ) : (
                  <p className="text-xs text-amber-600">
                    {minLetters - wordCount} more {minLetters - wordCount === 1 ? 'word' : 'words'} needed
                    <span className="text-slate-400 ml-1">(minimum {minLetters} words)</span>
                  </p>
                )}
                <p className="text-xs text-slate-400">{wordCount} {wordCount === 1 ? 'word' : 'words'}</p>
              </div>
            )}
          </div>
        );

      case "Int":
      case "Float":
        return (
          <input
            type="number"
            placeholder={field.placeholder}
            value={value || ""}
            onChange={(e) => onChange(field.fieldname, e.target.value)}
            className={baseInputClasses}
            disabled={field.read_only}
            required={field.required}
            step={field.fieldtype === "Float" ? "0.01" : "1"}
          />
        );

      case "Date":
        return (
          <DatePicker
            value={value}
            onChange={(dateStr) => onChange(field.fieldname, dateStr)}
            disabled={field.read_only}
            required={field.required}
            minDate={parseDate(field.minDate)}
            maxDate={parseDate(field.maxDate)}
            placeholder={field.placeholder || "DD-MM-YYYY"}
            className={baseInputClasses}
          />
        );

      case "Time":
        return (
          <input
            type="time"
            placeholder={field.placeholder}
            value={value || ""}
            onChange={(e) => onChange(field.fieldname, e.target.value)}
            className={baseInputClasses}
            disabled={field.read_only}
            required={field.required}
          />
        );

      case "Datetime":
        return (
          <input
            type="datetime-local"
            placeholder={field.placeholder}
            value={value || ""}
            onChange={(e) => onChange(field.fieldname, e.target.value)}
            className={baseInputClasses}
            disabled={field.read_only}
            required={field.required}
          />
        );

      case "Data":
      default:
        return (
          <input
            type="text"
            placeholder={field.placeholder}
            value={value || ""}
            onChange={(e) => onChange(field.fieldname, e.target.value)}
            className={baseInputClasses}
            disabled={field.read_only}
            required={field.required}
            maxLength={field.maxLength}
          />
        );

      case "File":

        const clearFile = (reason = "") => {
          setFileError(reason);
          setFileName("");
          onChange(field.fieldname, null);
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        };

        const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (!file) return clearFile();

          // Some systems report no type, or another one, for a PDF
          const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
          if (!isPdf) return clearFile("Only PDF files are supported.");
          if (file.size > 5 * 1024 * 1024) return clearFile("File size must be less than 5MB.");

          setFileError("");
          setFileName(file.name);
          onChange(field.fieldname, file);
        };

        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".pdf,application/pdf"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={field.read_only}
                  aria-label={field.label}
                  aria-invalid={!!(error || fileError)}
                  aria-describedby={fileError ? fileErrorId : undefined}
                />
                <div className={`w-full px-3 py-2 bg-white border rounded-lg text-sm text-slate-900 flex items-center justify-between ${error || fileError ? "border-red-500" : "border-slate-200"} ${field.read_only ? "bg-slate-50 cursor-not-allowed" : "cursor-pointer hover:border-accent transition-colors"}`}>
                  <span className={`truncate ${fileName ? "text-slate-900" : "text-slate-400"}`}>
                    {fileName || field.placeholder || "Choose file..."}
                  </span>
                  <span className="text-xs bg-accent/10 text-accent px-2 py-1 rounded">
                    Browse
                  </span>
                </div>
              </div>
            </div>
            {fileError && (
              <p id={fileErrorId} role="alert" className="text-xs text-red-500">{fileError}</p>
            )}
            {fileName && (
              <div className="flex items-center gap-2 text-xs text-emerald-600">
                <span>✓</span>
                <span className="truncate">{fileName}</span>
                <button
                  type="button"
                  onClick={() => clearFile()}
                  className="text-red-500 hover:text-red-700 ml-auto"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="space-y-1" data-field={field.fieldname}>
      {field.fieldtype !== "Check" && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <label className="text-sm font-medium text-slate-700">
            {field.label}
            {field.required && <span className="text-red-500 ml-1">*</span>}
          </label>
          {isMulti && (maxSelections !== undefined || selectedCount > 0) && (
            <span
              data-selected-count
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${overLimit ? "bg-red-100 text-red-700" : limitReached ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
            >
              {maxSelections !== undefined ? `${selectedCount} / ${maxSelections} selected` : `${selectedCount} selected`}
            </span>
          )}
        </div>
      )}

      {field.description && field.fieldtype !== "Check" && (
        <p id={descriptionId} className="text-xs leading-relaxed text-slate-500">{field.description}</p>
      )}

      {renderField()}

      {/* A file that was just refused explains itself */}
      {error && !fileError && (
        <p className="text-xs text-red-500 mt-1">{error}</p>
      )}
    </div>
  );
}
