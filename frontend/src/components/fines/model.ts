import { uploadFile } from "../Evidence";
const vietnamClock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "medium",
  hour12: false
});
export const fineDate = (value: string) => (value ? vietnamClock.format(new Date(value)) : "Chưa ghi nhận");
export { stages, actions, parties } from "../../services/fineLabels";
type Money = number | string;
export type FineRow = {
  id: string;
  rentalId: string;
  noticeNo: string;
  plateNumber: string;
  occurredAt: string;
  amount: Money;
  dueAmount: Money | null;
  status: string;
  responsible: string | null;
  payee: string | null;
  paymentMethod: string | null;
};
export type Fine = FineRow & {
  issuer: string;
  location: string;
  violation: string;
  legSequence: number | null;
  paymentRef: string | null;
  version: number;
  settledAt?: string;
  customerLedgerId?: string;
  ownerLedgerId?: string;
  events: {
    id: string;
    action: string;
    role: string;
    note: string;
    createdAt: string;
    hasFile: boolean;
    reference?: string;
    responsible?: string;
    payee?: string;
    amount: Money;
  }[];
};
export type Dossier = {
  bookingCode: string;
  rentalMode: string;
  plateNumber: string;
  actualStartAt: string | null;
  actualReturnAt: string | null;
  legs: { vehicleLabel: string; sequence: number; startAt: string; endAt: string }[];
  priorCharges: { description: string; amount: Money }[];
  role: string | null;
  manage: boolean;
  finance: boolean;
  canOpen: boolean;
  hasOwner: boolean;
  hasDriver: boolean;
  items: Fine[];
};
export type Send = (
  endpoint: string,
  body: Record<string, unknown>,
  file?: File,
  stage?: string
) => Promise<boolean>;
export const field = "block w-full min-w-0 border border-slate-300 rounded-xl p-2 bg-white text-slate-900";
export const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
export const fileOf = (form: FormData) => {
  const file = form.get("file");
  return file instanceof File && file.size ? file : undefined;
};
export function uploadFine(id: string, file: File, stage: string) {
  return uploadFile("/rentals/" + id + "/fines/files/" + stage, file, true);
}
