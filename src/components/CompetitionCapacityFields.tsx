"use client";
export default function CompetitionCapacityFields({ value, onChange, disabled = false }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return <div className="amp-edit-field">
    <span className="amp-lbl">Места за състезанието</span>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <button type="button" className={`amp-btn ${value === "" ? "amp-btn--primary" : "amp-btn--ghost"}`} aria-pressed={value === ""} disabled={disabled} onClick={() => onChange("")}>Без ограничение</button>
      <button type="button" className={`amp-btn ${value !== "" ? "amp-btn--primary" : "amp-btn--ghost"}`} aria-pressed={value !== ""} disabled={disabled} onClick={() => onChange(value || "10")}>Със записване</button>
    </div>
    {value !== "" && <label className="amp-edit-field"><span className="amp-lbl">Брой места (1–200)</span><input type="number" className="amp-edit-input" min={1} max={200} step={1} required value={value} disabled={disabled} onChange={(event) => onChange(event.target.value || "0")} /></label>}
    {value !== "" && <p className="amp-hint">След запълване на местата участниците се включват в чакащ списък. При отказ първият чакащ се записва автоматично.</p>}
  </div>;
}
