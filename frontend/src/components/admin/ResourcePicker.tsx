import { useState } from "react";
import { useResource } from "../../services/live";
import type { Page } from "../../types";
import { Pager } from "../LiveUI";

export function ResourcePicker({
  kind,
  label,
  value,
  selectedLabel,
  change
}: {
  kind: "vehicle" | "driver";
  label: string;
  value: string;
  selectedLabel?: string;
  change: (id: string, label: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const result = useResource<Page<{ id: string; label: string }>>(
    `/admin/operations/resources?kind=${kind}&search=${encodeURIComponent(search)}&page=${page}`
  );
  return (
    <div className="space-y-2 min-w-0">
      <label className="block">
        Tìm {label.toLowerCase()}
        <input
          className="w-full"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </label>
      <label className="block">
        {label}
        <select
          aria-label={label}
          className="w-full"
          value={value}
          onChange={(event) => change(event.target.value, event.target.selectedOptions[0]?.text ?? "")}
        >
          <option value="">Chưa chọn</option>
          {value && !result.data?.items.some((item) => item.id === value) && (
            <option value={value}>{selectedLabel || value}</option>
          )}
          {result.data?.items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      {result.error && <p role="alert">{result.error}</p>}
      {result.data && result.data.total > result.data.limit && (
        <Pager
          page={result.data.page}
          total={result.data.total}
          pageSize={result.data.limit}
          change={setPage}
        />
      )}
    </div>
  );
}
