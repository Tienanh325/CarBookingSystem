import { useState } from "react";
import { useResource } from "../../services/live";
import { money, type Page } from "../../types";
import { Feedback, Modal, Pager } from "../LiveUI";
import { fineDate, stages, parties, field, type FineRow } from "./model";
import { FinePanel } from "./FinePanel";

type Row = FineRow & { rental: { bookingCode: string } };
type Queue = Page<Row> & {
  summary: {
    status: string;
    paymentMethod: string | null;
    _sum: { dueAmount: string | null };
    _count: number;
  }[];
};
export function FineQueue({ admin = false }: { admin?: boolean }) {
  const [selected, open] = useState<Row>();
  const [page, setPage] = useState(1);
  const [search, searchFor] = useState("");
  const [status, filter] = useState("");
  const [expanded, expand] = useState(admin);
  const params = new URLSearchParams({ page: String(page), search });
  if (status) params.set("status", status);
  const { data, error, loading, reload } = useResource<Queue>(
    (admin ? "/admin" : "/rentals") + "/fines?" + params
  );
  const sum = (stage: string, method?: string) =>
    Number(
      data?.summary.find((row) => row.status === stage && (!method || row.paymentMethod === method))?._sum
        .dueAmount ?? 0
    );
  if (!admin && !data?.total && !error && !search && !status && !selected) return null;
  return (
    <section
      className="space-y-3 rounded-2xl border bg-white p-4 text-slate-900"
      aria-label="Danh sách phạt nguội"
    >
      {admin ? (
        <>
          <p>
            Tiếp nhận hồ sơ mới tại <strong>Đơn thuê xe → Chi tiết đơn đã hoàn tất → Phạt nguội</strong>.
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                ["Chờ thanh toán", sum("ACCEPTED")],
                ["Chờ đối soát", sum("PAYMENT_REVIEW")],
                ["Đã thu qua ví", sum("SETTLED", "WALLET")],
                ["Đã nộp ngoài ví", sum("SETTLED", "EXTERNAL")]
              ] as const
            ).map(([key, n]) => (
              <div key={key} className="rounded-xl bg-slate-50 p-3 text-sm">
                {key}
                <strong className="block">{money(n)}</strong>
              </div>
            ))}
          </div>
          <p className="text-xs">
            Tổng theo bộ lọc hiện tại. Khoản đang khiếu nại chưa tính vào số chờ thanh toán.
          </p>
        </>
      ) : (
        <button
          type="button"
          className="font-bold underline"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          Phạt nguội sau chuyến ({data?.total ?? 0}) · {expanded ? "Thu gọn" : "Xem hồ sơ"}
        </button>
      )}
      {expanded && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              aria-label="Tìm hồ sơ phạt nguội"
              placeholder="Mã đơn, biển số hoặc số thông báo"
              maxLength={100}
              value={search}
              className={field}
              onChange={(e) => {
                setPage(1);
                searchFor(e.target.value);
              }}
            />
            <select
              className={field}
              aria-label="Trạng thái phạt nguội"
              value={status}
              onChange={(e) => {
                setPage(1);
                filter(e.target.value);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(stages).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <Feedback loading={loading} error={error} />
          {data?.items.map((row) => (
            <button
              type="button"
              key={row.id}
              onClick={() => open(row)}
              className="flex flex-wrap justify-between gap-3 border-t p-3 w-full text-left hover:bg-slate-50"
            >
              <span className="min-w-0 break-words">
                <strong>
                  {row.rental.bookingCode} · {row.plateNumber}
                </strong>
                <span className="block">
                  Số {row.noticeNo} · {fineDate(row.occurredAt)}
                </span>
              </span>
              <span>
                <strong>{stages[row.status]}</strong>
                <span className="block">
                  {row.responsible && parties[row.responsible] + " · "}
                  {money(row.dueAmount ?? row.amount)}
                </span>
              </span>
            </button>
          ))}
          {!loading && data && !data.items.length && <p>Không có hồ sơ phù hợp.</p>}
          {data && <Pager page={page} total={data.total} pageSize={10} itemLabel="hồ sơ" change={setPage} />}
          <button type="button" className="secondary-button" onClick={() => void reload()}>
            Làm mới danh sách
          </button>
        </>
      )}
      {selected && (
        <Modal title="Phạt nguội và truy thu" close={() => open(undefined)}>
          <FinePanel
            key={selected.id}
            focus={selected.id}
            rentalId={selected.rentalId}
            changed={() => void reload()}
          />
        </Modal>
      )}
    </section>
  );
}
