import "./CoreNumberField.css";

interface CoreNumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
}

export function CoreNumberField({
  label,
  value,
  onChange,
  min,
  max,
}: CoreNumberFieldProps) {
  return (
    <label className="core-number-field">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
