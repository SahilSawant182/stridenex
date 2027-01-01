import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface DatePickerProps {
  value?: string
  onChange?: (date: string | undefined) => void
  placeholder?: string
  disabled?: boolean
  required?: boolean
  className?: string
  minDate?: Date
  maxDate?: Date
  hideIcon?: boolean
}

/** Reads "YYYY-MM-DD" as a local date; new Date() would take it as UTC, a day earlier west of Greenwich. */
export const parseDate = (value?: string): Date | undefined => {
  if (!value) return undefined
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) ?? []
  if (!year) {
    const parsed = new Date(value)
    return isNaN(parsed.getTime()) ? undefined : parsed
  }
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  // Dates like 2001-02-29 would roll over into the next month
  return date.getMonth() === Number(month) - 1 ? date : undefined
}

export function DatePicker({
  value,
  onChange,
  placeholder = "DD-MM-YYYY",
  disabled,
  required,
  className,
  minDate,
  maxDate,
  hideIcon = false
}: DatePickerProps) {
  const dateValue = parseDate(value)
  const [open, setOpen] = React.useState(false)
  const [month, setMonth] = React.useState<Date>(() => dateValue ?? new Date())

  // Follow the value when it is changed from outside
  const [syncedValue, setSyncedValue] = React.useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    if (dateValue) setMonth(dateValue)
  }

  // Always open on the selected date, or else on the allowed month closest to today
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      const today = new Date()
      setMonth(dateValue ?? (maxDate && today > maxDate ? maxDate : minDate && today < minDate ? minDate : today))
    }
    setOpen(nextOpen)
  }

  // No point in offering years after maxDate, unless the current value is there
  const lastMonth = maxDate && dateValue && dateValue > maxDate ? dateValue : maxDate

  // Construct disabled prop
  let disabledProp: any = disabled;
  if (!disabled && (minDate || maxDate)) {
    disabledProp = {};
    if (minDate) disabledProp.before = minDate;
    if (maxDate) disabledProp.after = maxDate;
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          disabled={disabled}
          className={cn(
            "w-full justify-start text-left bg-white min-h-10 px-3 py-2 rounded-md border border-slate-200 hover:!bg-slate-50 focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent transition-all text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 capitalize font-normal",
            !dateValue ? "text-slate-400 hover:!text-slate-400" : "hover:!text-slate-900",
            className
          )}
        >
          {!hideIcon && <CalendarIcon className="mr-2 h-4 w-4" />}
          {dateValue ? format(dateValue, "dd-MM-yyyy") : <span>{placeholder || "DD-MM-YYYY"}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 z-[9999]" align="start">
        <Calendar
          mode="single"
          selected={dateValue}
          month={month}
          onMonthChange={setMonth}
          onSelect={(date) => {
            if (date) {
              const year = date.getFullYear()
              const month = String(date.getMonth() + 1).padStart(2, "0")
              const day = String(date.getDate()).padStart(2, "0")
              onChange?.(`${year}-${month}-${day}`)
            } else {
              onChange?.(undefined)
            }
            setOpen(false)
          }}
          disabled={disabledProp}
          captionLayout="dropdown"
          startMonth={new Date(1950, 0)}
          endMonth={lastMonth ?? new Date(2050, 11)}
        />
      </PopoverContent>
    </Popover>
  )
}
