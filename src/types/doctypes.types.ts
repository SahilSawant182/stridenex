export interface FormField {
  fieldname: string;
  label: string;
  fieldtype: string;
  required?: boolean;
  placeholder?: string;
  description?: string;
  options?: string[];
  read_only?: boolean;
  hidden?: boolean;
  layout?: 'half' | 'full';
  apiEndpoint?: string;
  apiParams?: Record<string, any>;
  mapOptions?: (data: any) => Array<{ value: string; label: string }>;
  multiSelect?: boolean;
  /** The most options a multiSelect field accepts; no limit when left out. */
  maxSelections?: number;
  inputClassName?: string;
  maxLength?: number;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
  accept?: string;
  minLetters?: number;
  allowCustom?: boolean;
  customPlaceholder?: string;
  onCreateCustomValue?: (value: string) => Promise<any>;
  /** Listed after the API results, and offered with `prompt` when there are none. */
  fallbackOption?: { value: string; label: string; prompt: string };
}

export interface FormConfig {
  doctype: string;
  fields: FormField[];
  buttonLabel?: string;
}