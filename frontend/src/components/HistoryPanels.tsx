import { FineQueue } from "./fines/FineQueue";
import { FinePanel } from "./fines/FinePanel";
import { hasDispute, DisputePanel } from "./DisputePanel";
import { useState } from "react";
import { useResource } from "../services/live";
import { date, labels, money, type Page, type RentalBooking } from "../types";
import { Pager, Modal } from "./LiveUI";
import { RentalDocuments } from "./RentalDocuments";

type Scope = "customer" | "owner" | "driver";
type Transaction = {
  id: string;
  createdAt: string;
  type: string;
  amount: string | number;
  description?: string;
};

export function RentalHistory({ scope, onSelect }: { scope: Scope; onSelect?: (id: string) => void }) {
  const [page, setPage] = useState(1);
  const [fineId, openFine] = useState("");
  const [caseId, openCase] = useState("");
  const [documentRentalId, setDocumentRentalId] = useState<string | null>(null);
  const result = useResource<Page<RentalBooking>>(`/rentals/history?as=${scope}&page=${page}&limit=10`);
  const selected = result.data?.items.find((r) => r.id === caseId);
  return (
    <section className="panel space-y-4" aria-label="Lịch sử đơn thuê">
      <h2>Lịch sử đơn thuê</h2>
      <FineQueue />
      {result.error && (
        <p role="alert">
          {result.error}
          <button onClick={() => void result.reload()}>Thử lại</button>
        </p>
      )}
      {result.loading && <p role="status">Đang tải lịch sử…</p>}
      {result.data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Xe</th>
                  <th>Thời gian</th>
                  <th>Trạng thái</th>
                  <th>Chứng từ</th>
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((rental) => (
                  <tr key={rental.id}>
                    <td>
                      {onSelect ? (
                        <button onClick={() => onSelect(rental.id)}>{rental.bookingCode}</button>
                      ) : (
                        rental.bookingCode
                      )}
                    </td>
                    <td>
                      {rental.vehicle?.brand} {rental.vehicle?.model}
                    </td>
                    <td>
                      {date(rental.pickupAt)} – {date(rental.returnAt)}
                    </td>
                    <td>
                      {labels[rental.status] ?? rental.status}
                      {hasDispute(rental) && (
                        <button
                          className="block underline font-semibold"
                          type="button"
                          onClick={() => openCase(rental.id)}
                        >
                          {rental.status === "DISPUTED" ? "Gửi bằng chứng" : "Xem kết quả tranh chấp"}
                        </button>
                      )}
                      {scope === "owner" && rental.rating && (
                        <div className="max-w-xs whitespace-normal break-words text-sm">
                          {rental.rating.vehicleScore && (
                            <p>
                              Xe · {rental.rating.vehicleScore}/5 {rental.rating.comment}
                            </p>
                          )}
                          {rental.rating.ownerScore && (
                            <p>
                              Chủ xe · {rental.rating.ownerScore}/5 {rental.rating.ownerComment}
                            </p>
                          )}
                        </div>
                      )}
                      {scope === "driver" && rental.rating?.driverScore && (
                        <p className="max-w-xs whitespace-normal break-words text-sm">
                          Tài xế · {rental.rating.driverScore}/5 {rental.rating.driverComment}
                        </p>
                      )}
                      {scope === "customer" && onSelect && rental.status === "COMPLETED" && (
                        <button
                          type="button"
                          className="block text-sm font-semibold underline"
                          onClick={() => onSelect(rental.id)}
                        >
                          {rental.rating ? "Xem đánh giá" : "Đánh giá chuyến"}
                        </button>
                      )}
                    </td>
                    <td>
                      <button type="button" onClick={() => setDocumentRentalId(rental.id)}>
                        Hồ sơ {rental.bookingCode}
                      </button>
                      {rental.status === "COMPLETED" && rental.vehicleId && (
                        <button
                          type="button"
                          className="block font-semibold underline text-sm"
                          onClick={() => openFine(rental.id)}
                        >
                          Phạt nguội
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!result.data.total && <p>Chưa có đơn thuê.</p>}
          <Pager
            page={result.data.page}
            total={result.data.total}
            pageSize={result.data.limit}
            itemLabel="đơn"
            change={setPage}
          />
        </>
      )}
      {selected && (
        <Modal title="Tranh chấp và bồi thường" close={() => openCase("")}>
          <DisputePanel key={selected.id} rental={selected} />
        </Modal>
      )}
      {fineId && (
        <Modal title="Phạt nguội và truy thu" close={() => openFine("")}>
          <FinePanel key={fineId} rentalId={fineId} />
        </Modal>
      )}
      {documentRentalId && (
        <Modal title="Hợp đồng và chứng từ" close={() => setDocumentRentalId(null)}>
          <RentalDocuments key={documentRentalId} rentalId={documentRentalId} expanded />
        </Modal>
      )}
    </section>
  );
}

export function WalletHistory({ scope }: { scope: Scope }) {
  const [page, setPage] = useState(1);
  const result = useResource<Page<Transaction>>(`/${scope}s/me/wallet/transactions?page=${page}&limit=10`);
  return (
    <section className="panel space-y-4" aria-label="Lịch sử giao dịch">
      <h2>Lịch sử giao dịch</h2>
      {result.error && (
        <p role="alert">
          {result.error}
          <button onClick={() => void result.reload()}>Thử lại</button>
        </p>
      )}
      {result.loading && <p role="status">Đang tải giao dịch…</p>}
      {result.data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Nội dung</th>
                  <th>Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((tx) => (
                  <tr key={tx.id}>
                    <td>{date(tx.createdAt)}</td>
                    <td>{tx.description || labels[tx.type] || tx.type}</td>
                    <td>{money(tx.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!result.data.total && <p>Chưa có giao dịch.</p>}
          <Pager
            page={result.data.page}
            total={result.data.total}
            pageSize={result.data.limit}
            itemLabel="giao dịch"
            change={setPage}
          />
        </>
      )}
    </section>
  );
}
