import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Car,
  Check,
  ChevronDown,
  CreditCard,
  Eye,
  Fuel,
  Gauge,
  History,
  Home,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet
} from "lucide-react";
import { AddressAutocomplete } from "../components/AddressAutocomplete";
import { CustomerKycTab, CustomerRentalsTab, CustomerWalletTab } from "../components/CustomerAccountViews";
import { CustomerGuideSections } from "../components/CustomerGuideSections";
import { CustomerHomeView } from "../components/CustomerHomeView";
import { Feedback } from "../components/LiveUI";
import { MapCanvas } from "../components/MapCanvas";
import { VehicleDetailModal, VehicleThumbnail } from "../components/VehicleVisual";
import { apiRequest, mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import {
  labels,
  money,
  terminal,
  type CustomerDocument,
  type CustomerWallet,
  type Page,
  type Point,
  type RentalBooking,
  type RentalQuote,
  type Vehicle,
  type VehicleType
} from "../types";

type Tab = "home" | "book" | "rentals" | "kyc" | "wallet";
type PriceRange = "" | "UNDER_300K" | "300K_800K" | "800K_1200K" | "OVER_1200K";
type SortOption = "default" | "price_asc" | "price_desc" | "deposit_asc";

const LICENSE_RANK: Record<string, string[]> = {
  A1: ["A1", "A2", "A"],
  A2: ["A2", "A"],
  A: ["A"],
  B1: ["B1", "B2", "B", "C", "D", "E", "FB2", "FC", "FD", "FE"],
  B2: ["B2", "B", "C", "D", "E", "FB2", "FC", "FD", "FE"],
  B: ["B", "B2", "C", "D", "E"],
  C: ["C", "D", "E", "FC", "FD", "FE"],
  D: ["D", "E", "FD", "FE"],
  E: ["E", "FE"]
};

function licenseCovers(held: string | null | undefined, required: string | undefined) {
  if (!required) return true;
  if (!held) return false;
  const h = held.trim().toUpperCase();
  const r = required.trim().toUpperCase();
  return (LICENSE_RANK[r] ?? [r]).includes(h);
}

function defaultSlot(offsetHours: number) {
  const target = new Date(Date.now() + offsetHours * 3_600_000 + 7 * 3_600_000);
  target.setUTCMinutes(0, 0, 0);
  return target.toISOString().slice(0, 16);
}

function toIsoWithOffset(localValue: string) {
  return new Date(`${localValue}:00+07:00`).toISOString();
}

export function CustomerPortal() {
  const { socket } = useLive();
  const [tab, setTab] = useState<Tab>("home");
  const [rentalMode, setRentalMode] = useState<"SELF_DRIVE" | "WITH_DRIVER">("SELF_DRIVE");
  const [pickupMethod, setPickupMethod] = useState<"SELF_PICKUP" | "DELIVERY">("SELF_PICKUP");
  const [categoryFilter, setCategoryFilter] = useState<"" | "CAR" | "MOTORBIKE">("");
  const [ownershipFilter, setOwnershipFilter] = useState<"" | "PLATFORM" | "PARTNER">("");
  const [transmissionFilter, setTransmissionFilter] = useState<"" | "AUTO" | "MANUAL">("");
  const [fuelFilter, setFuelFilter] = useState<"" | "ELECTRIC" | "GASOLINE" | "HYBRID" | "DIESEL">("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [priceRange, setPriceRange] = useState<PriceRange>("");
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [licenseClassFilter, setLicenseClassFilter] = useState("");
  const [minSeats, setMinSeats] = useState("");
  const [maxDeposit, setMaxDeposit] = useState("");
  const [featureFilter, setFeatureFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [pickupInput, setPickupInput] = useState(() => defaultSlot(4));
  const [returnInput, setReturnInput] = useState(() => defaultSlot(28));
  const [deliveryPoint, setDeliveryPoint] = useState<Point | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [inspectedVehicle, setInspectedVehicle] = useState<Vehicle | null>(null);
  const [includeTripInsurance, setIncludeTripInsurance] = useState(true);
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"WALLET" | "VIETQR" | "CASH">("WALLET");
  const [quote, setQuote] = useState<RentalQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [quoteBusy, setQuoteBusy] = useState(false);

  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedRental, setSelectedRental] = useState<RentalBooking | null>(null);
  const [topUpAmount, setTopUpAmount] = useState("2000000");

  const vehicleTypes = useResource<VehicleType[]>("/vehicle-types");
  const catalogParams = new URLSearchParams({
    rentalMode,
    pickupAt: toIsoWithOffset(pickupInput),
    returnAt: toIsoWithOffset(returnInput),
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(ownershipFilter ? { ownershipType: ownershipFilter } : {}),
    ...(transmissionFilter ? { transmission: transmissionFilter } : {}),
    ...(fuelFilter ? { fuelType: fuelFilter } : {}),
    ...(searchKeyword.trim() ? { search: searchKeyword.trim() } : {}),
    ...(vehicleTypeId ? { vehicleTypeId } : {}),
    ...(minSeats ? { minSeats } : {}),
    ...(pickupMethod === "DELIVERY" ? { supportsDelivery: "true" } : {}),
    limit: "50"
  });
  const catalog = useResource<Page<Vehicle>>(`/vehicles/available?${catalogParams}`);
  const rentals = useResource<RentalBooking[]>("/rentals?as=customer");
  const docs = useResource<CustomerDocument[]>("/customers/me/documents");
  const wallet = useResource<CustomerWallet>("/customers/me/wallet");

  const licenseClassOptions = useMemo(() => {
    const classes = (vehicleTypes.data ?? []).map((vt) => vt.requiredLicenseClass).filter(Boolean);
    return Array.from(new Set(classes)).sort();
  }, [vehicleTypes.data]);

  const vehicles = useMemo(() => {
    const raw = catalog.data?.items ?? [];
    const filtered = raw.filter((v) => {
      const rate = Number(v.dailyRate);
      if (priceRange === "UNDER_300K" && rate >= 300_000) return false;
      if (priceRange === "300K_800K" && (rate < 300_000 || rate > 800_000)) return false;
      if (priceRange === "800K_1200K" && (rate <= 800_000 || rate > 1_200_000)) return false;
      if (priceRange === "OVER_1200K" && rate <= 1_200_000) return false;
      if (licenseClassFilter && v.vehicleType?.requiredLicenseClass !== licenseClassFilter) return false;
      if (maxDeposit && Number(v.securityDepositAmount) > Number(maxDeposit)) return false;
      if (
        featureFilter &&
        !(v.features ?? []).some((f) => f.toLowerCase().includes(featureFilter.toLowerCase()))
      ) {
        return false;
      }
      return true;
    });
    if (sortBy === "price_asc") {
      return [...filtered].sort((a, b) => Number(a.dailyRate) - Number(b.dailyRate));
    }
    if (sortBy === "price_desc") {
      return [...filtered].sort((a, b) => Number(b.dailyRate) - Number(a.dailyRate));
    }
    if (sortBy === "deposit_asc") {
      return [...filtered].sort((a, b) => Number(a.securityDepositAmount) - Number(b.securityDepositAmount));
    }
    return filtered;
  }, [catalog.data?.items, priceRange, licenseClassFilter, maxDeposit, featureFilter, sortBy]);

  const advancedActiveCount = [
    vehicleTypeId,
    licenseClassFilter,
    minSeats,
    transmissionFilter,
    fuelFilter,
    maxDeposit,
    featureFilter,
    sortBy !== "default" ? sortBy : ""
  ].filter(Boolean).length;

  function resetAdvancedFilters() {
    setVehicleTypeId("");
    setLicenseClassFilter("");
    setMinSeats("");
    setTransmissionFilter("");
    setFuelFilter("");
    setMaxDeposit("");
    setFeatureFilter("");
    setPriceRange("");
    setSortBy("default");
  }
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0] ?? null;
  const activeRental = rentals.data?.find((r) => !terminal(r.status)) ?? null;

  useEffect(() => {
    if (!selectedVehicle && vehicles.length) {
      setSelectedVehicleId(vehicles[0].id);
    } else if (selectedVehicle && selectedVehicle.id !== selectedVehicleId) {
      setSelectedVehicleId(selectedVehicle.id);
    }
  }, [vehicles, selectedVehicle, selectedVehicleId]);

  useEffect(() => {
    if (!socket || !activeRental?.id) return;
    socket.emit("join:rental", activeRental.id);
    return () => {
      socket.emit("leave:rental", activeRental.id);
    };
  }, [socket, activeRental?.id]);

  useEffect(() => {
    if (!selectedVehicle) {
      setQuote(null);
      return;
    }
    const pickupIso = toIsoWithOffset(pickupInput);
    const returnIso = toIsoWithOffset(returnInput);
    if (new Date(returnIso) <= new Date(pickupIso)) {
      setQuote(null);
      setQuoteError("Thời gian trả xe phải sau thời gian nhận xe.");
      return;
    }
    if (pickupMethod === "DELIVERY" && !deliveryPoint) {
      setQuote(null);
      setQuoteError("Vui lòng chọn địa chỉ giao xe tận nơi.");
      return;
    }
    let cancelled = false;
    setQuoteBusy(true);
    setQuoteError("");
    void apiRequest<RentalQuote>("/rentals/estimate", {
      method: "POST",
      body: JSON.stringify({
        vehicleId: selectedVehicle.id,
        pickupAt: pickupIso,
        returnAt: returnIso,
        rentalMode,
        pickupMethod,
        ...(pickupMethod === "DELIVERY" && deliveryPoint ? { deliveryPoint } : {}),
        ...(appliedPromo ? { promotionCode: appliedPromo } : {}),
        includeTripInsurance
      })
    })
      .then((res) => {
        if (!cancelled) setQuote(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null);
          setQuoteError((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedVehicle,
    pickupInput,
    returnInput,
    rentalMode,
    pickupMethod,
    deliveryPoint,
    appliedPromo,
    includeTripInsurance
  ]);

  async function inspectVehicleDetail(vehicle: Vehicle) {
    setInspectedVehicle(vehicle);
    try {
      const full = await apiRequest<Vehicle>(`/vehicles/${vehicle.id}`);
      setInspectedVehicle(full);
    } catch {
      // Keep basic catalog details if detail endpoint fails transiently
    }
  }

  async function bookRental(e: FormEvent) {
    e.preventDefault();
    if (!selectedVehicle) return;
    setSubmitBusy(true);
    setSubmitError("");
    setNotice("");
    try {
      const created = await mutate<RentalBooking>("/rentals", {
        vehicleId: selectedVehicle.id,
        pickupAt: toIsoWithOffset(pickupInput),
        returnAt: toIsoWithOffset(returnInput),
        rentalMode,
        pickupMethod,
        ...(pickupMethod === "DELIVERY" && deliveryPoint ? { deliveryPoint } : {}),
        ...(appliedPromo ? { promotionCode: appliedPromo } : {}),
        includeTripInsurance,
        paymentMethod
      });
      await Promise.all([rentals.reload(), wallet.reload(), catalog.reload()]);
      setNotice(`Đặt xe ${created.bookingCode} thành công (${labels[created.status] ?? created.status}).`);
      setTab("rentals");
      setSelectedRental(created);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitBusy(false);
    }
  }

  async function runRentalAction(path: string, body: unknown = {}, msg = "Thao tác thành công") {
    setSubmitBusy(true);
    setSubmitError("");
    setNotice("");
    try {
      const updated = await mutate<RentalBooking>(path, body);
      await Promise.all([rentals.reload(), wallet.reload()]);
      if (updated?.id) setSelectedRental(updated);
      setNotice(msg);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitBusy(false);
    }
  }

  async function submitKyc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitBusy(true);
    setSubmitError("");
    setNotice("");
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      const type = String(f.get("type"));
      await mutate("/customers/me/documents", {
        type,
        documentNumber: String(f.get("documentNumber")),
        ...(type === "DRIVER_LICENSE" ? { licenseClass: String(f.get("licenseClass") || "B2") } : {}),
        ...(f.get("expiresAt") ? { expiresAt: new Date(String(f.get("expiresAt"))).toISOString() } : {})
      });
      form.reset();
      await docs.reload();
      setNotice("Đã gửi giấy tờ KYC, vui lòng chờ nhân viên duyệt.");
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitBusy(false);
    }
  }

  async function createTopUp(e: FormEvent) {
    e.preventDefault();
    setSubmitBusy(true);
    setSubmitError("");
    try {
      await mutate("/customers/me/wallet/top-ups", { amount: Number(topUpAmount) });
      await wallet.reload();
      setNotice("Đã tạo mã VietQR nạp tiền vào ví GoRent.");
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitBusy(false);
    }
  }

  const displayedRental = selectedRental ?? activeRental;
  const approvedId = docs.data?.some((d) => d.type === "IDENTITY" && d.status === "APPROVED") ?? false;
  const approvedLicenses =
    docs.data?.filter(
      (d) =>
        d.type === "DRIVER_LICENSE" &&
        d.status === "APPROVED" &&
        (!d.expiresAt || new Date(d.expiresAt) > new Date(toIsoWithOffset(returnInput)))
    ) ?? [];
  const requiredLicense = selectedVehicle?.vehicleType?.requiredLicenseClass;
  const hasMatchingLicense = approvedLicenses.some((d) => licenseCovers(d.licenseClass, requiredLicense));
  const kycBlocked =
    rentalMode === "SELF_DRIVE" &&
    (quote?.kycStatus ? !quote.kycStatus.ok : docs.data !== null && (!approvedId || !hasMatchingLicense));
  const kycWarningText =
    quote?.kycStatus && !quote.kycStatus.ok
      ? quote.kycStatus.reason
      : !approvedId || !approvedLicenses.length
        ? "Cần duyệt CCCD & GPLX còn hạn trước khi đặt thuê xe tự lái."
        : `Xe này yêu cầu GPLX hạng ${requiredLicense ?? "phù hợp"} (hiện có hạng ${approvedLicenses[0]?.licenseClass ?? "—"}).`;

  return (
    <div className="customer-workspace">
      <header className="workspace-topbar">
        <div className="panel-heading">
          <span className="eyebrow">GoRent 3-in-1 · Thuê xe hợp nhất</span>
          <h1>Chọn xe phù hợp nhu cầu</h1>
          <p>Xe máy, ô tô 4-7 chỗ, xe điện B2C & đối tác P2P — minh bạch cọc thế chấp và hóa đơn VAT.</p>
        </div>

        <nav className="live-tabs" aria-label="Cổng khách thuê">
          {(
            [
              ["home", "Trang chủ", Home],
              ["book", "Đặt xe", Car],
              ["rentals", `Đơn thuê (${rentals.data?.length ?? 0})`, History],
              ["kyc", "KYC & GPLX", BadgeCheck],
              ["wallet", "Ví & Cọc", Wallet]
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>
      </header>

      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={submitError || catalog.error || rentals.error} />

      {tab === "home" && (
        <CustomerHomeView
          vehicles={catalog.data?.items ?? []}
          vehicleTypes={vehicleTypes.data ?? []}
          onNavigateToBook={(params) => {
            if (params?.rentalMode) setRentalMode(params.rentalMode);
            if (params?.locationKeyword) setSearchKeyword(params.locationKeyword);
            if (params?.category) setCategoryFilter(params.category);
            if (params?.vehicleTypeId) setVehicleTypeId(params.vehicleTypeId);
            setTab("book");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onInspectVehicle={inspectVehicleDetail}
          onSelectVehicle={(vehicleId) => {
            setSelectedVehicleId(vehicleId);
            setTab("book");
          }}
        />
      )}

      {tab === "book" && (
        <>
          <section className="search-filter-card" aria-label="Bộ lọc tìm xe trống lịch">
            <div className="segmented-control" role="group" aria-label="Chế độ thuê xe">
              <button
                type="button"
                className={rentalMode === "SELF_DRIVE" ? "active" : ""}
                onClick={() => setRentalMode("SELF_DRIVE")}
              >
                Tự lái (cần KYC + Cọc)
              </button>
              <button
                type="button"
                className={rentalMode === "WITH_DRIVER" ? "active" : ""}
                onClick={() => setRentalMode("WITH_DRIVER")}
              >
                Có tài xế (Miễn cọc xe)
              </button>
            </div>

            <div className="search-primary-row">
              <label>
                Tìm theo tên xe / khu vực
                <span className="address-input-wrap" style={{ minHeight: 42 }}>
                  <Search size={15} />
                  <input
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    placeholder="VinFast, City, Quận 1..."
                  />
                </span>
              </label>
              <label>
                Nhận xe lúc
                <input
                  type="datetime-local"
                  value={pickupInput}
                  required
                  onChange={(e) => setPickupInput(e.target.value)}
                />
              </label>
              <label>
                Trả xe lúc
                <input
                  type="datetime-local"
                  value={returnInput}
                  required
                  onChange={(e) => setReturnInput(e.target.value)}
                />
              </label>
              <label>
                Nhóm phương tiện
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
                >
                  <option value="">Tất cả (Ô tô & Xe máy)</option>
                  <option value="CAR">Ô tô</option>
                  <option value="MOTORBIKE">Xe máy</option>
                </select>
              </label>
              <label>
                Nguồn xe
                <select
                  value={ownershipFilter}
                  onChange={(e) => setOwnershipFilter(e.target.value as typeof ownershipFilter)}
                >
                  <option value="">Tất cả xe (B2C + P2P)</option>
                  <option value="PLATFORM">Đội xe GoRent (Duyệt ngay)</option>
                  <option value="PARTNER">Xe Đối tác (Chủ xe duyệt)</option>
                </select>
              </label>
            </div>

            <div className="search-secondary-row">
              <div className="filter-pills">
                <button
                  type="button"
                  className={`filter-chip ${transmissionFilter === "AUTO" ? "active" : ""}`}
                  onClick={() => setTransmissionFilter((p) => (p === "AUTO" ? "" : "AUTO"))}
                >
                  Số tự động
                </button>
                <button
                  type="button"
                  className={`filter-chip ${fuelFilter === "ELECTRIC" ? "active" : ""}`}
                  onClick={() => setFuelFilter((p) => (p === "ELECTRIC" ? "" : "ELECTRIC"))}
                >
                  Xe điện
                </button>
                <button
                  type="button"
                  className={`filter-chip ${pickupMethod === "DELIVERY" ? "active" : ""}`}
                  onClick={() => setPickupMethod((p) => (p === "DELIVERY" ? "SELF_PICKUP" : "DELIVERY"))}
                >
                  Hỗ trợ giao tận nơi
                </button>
              </div>
              <div className="search-secondary-controls">
                <label className="inline-select-label">
                  <span>Giá tiền:</span>
                  <select
                    aria-label="Giá tiền"
                    value={priceRange}
                    onChange={(e) => setPriceRange(e.target.value as PriceRange)}
                  >
                    <option value="">Tất cả mức giá</option>
                    <option value="UNDER_300K">Dưới 300.000đ/ngày</option>
                    <option value="300K_800K">300.000đ – 800.000đ/ngày</option>
                    <option value="800K_1200K">800.000đ – 1.200.000đ/ngày</option>
                    <option value="OVER_1200K">Trên 1.200.000đ/ngày</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={`filter-chip ${showAdvancedSearch || advancedActiveCount > 0 ? "active" : ""}`}
                  aria-expanded={showAdvancedSearch}
                  onClick={() => setShowAdvancedSearch((prev) => !prev)}
                >
                  <SlidersHorizontal size={14} />
                  <span>Tìm kiếm nâng cao{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ""}</span>
                  <ChevronDown
                    size={14}
                    style={{
                      transform: showAdvancedSearch ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 150ms ease"
                    }}
                  />
                </button>
              </div>
            </div>

            {showAdvancedSearch && (
              <div className="advanced-search-panel" aria-label="Tìm kiếm nâng cao">
                <div className="advanced-search-grid">
                  <label>
                    Phân khúc xe
                    <select value={vehicleTypeId} onChange={(e) => setVehicleTypeId(e.target.value)}>
                      <option value="">Mọi phân khúc ({vehicleTypes.data?.length ?? 0})</option>
                      {vehicleTypes.data?.map((vt) => (
                        <option key={vt.id} value={vt.id}>
                          {vt.name} ({vt.capacity} chỗ)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Hạng bằng lái (GPLX)
                    <select
                      value={licenseClassFilter}
                      onChange={(e) => setLicenseClassFilter(e.target.value)}
                    >
                      <option value="">Tất cả hạng bằng</option>
                      {licenseClassOptions.map((cls) => (
                        <option key={cls} value={cls}>
                          Hạng {cls}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Số chỗ tối thiểu
                    <select value={minSeats} onChange={(e) => setMinSeats(e.target.value)}>
                      <option value="">Bất kỳ</option>
                      <option value="2">Từ 2 chỗ</option>
                      <option value="4">Từ 4 chỗ</option>
                      <option value="5">Từ 5 chỗ</option>
                      <option value="7">Từ 7 chỗ</option>
                    </select>
                  </label>
                  <label>
                    Hộp số
                    <select
                      value={transmissionFilter}
                      onChange={(e) => setTransmissionFilter(e.target.value as typeof transmissionFilter)}
                    >
                      <option value="">Tất cả hộp số</option>
                      <option value="AUTO">Số tự động</option>
                      <option value="MANUAL">Số sàn</option>
                    </select>
                  </label>
                  <label>
                    Nhiên liệu
                    <select
                      value={fuelFilter}
                      onChange={(e) => setFuelFilter(e.target.value as typeof fuelFilter)}
                    >
                      <option value="">Tất cả nhiên liệu</option>
                      <option value="GASOLINE">Xăng</option>
                      <option value="ELECTRIC">Xe điện</option>
                      <option value="HYBRID">Hybrid</option>
                      <option value="DIESEL">Dầu</option>
                    </select>
                  </label>
                  <label>
                    Cọc thế chấp tối đa
                    <select value={maxDeposit} onChange={(e) => setMaxDeposit(e.target.value)}>
                      <option value="">Không giới hạn</option>
                      <option value="2000000">≤ 2.000.000đ</option>
                      <option value="3000000">≤ 3.000.000đ</option>
                      <option value="5000000">≤ 5.000.000đ</option>
                    </select>
                  </label>
                  <label>
                    Trang bị / Tiện ích
                    <select value={featureFilter} onChange={(e) => setFeatureFilter(e.target.value)}>
                      <option value="">Tất cả trang bị</option>
                      <option value="Camera 360">Camera 360</option>
                      <option value="ADAS">Hỗ trợ lái ADAS</option>
                      <option value="CarPlay">Apple CarPlay</option>
                      <option value="ABS">Phanh ABS</option>
                      <option value="VETC">Thu phí tự động VETC</option>
                    </select>
                  </label>
                  <label>
                    Sắp xếp kết quả
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)}>
                      <option value="default">Đề xuất & Đánh giá cao</option>
                      <option value="price_asc">Giá ngày: Thấp → Cao</option>
                      <option value="price_desc">Giá ngày: Cao → Thấp</option>
                      <option value="deposit_asc">Cọc thế chấp thấp nhất</option>
                    </select>
                  </label>
                </div>
                <div className="advanced-search-footer">
                  <span className="muted-copy">
                    Tìm thấy <strong>{vehicles.length}</strong> xe phù hợp với tiêu chí chi tiết
                  </span>
                  <button type="button" className="text-button" onClick={resetAdvancedFilters}>
                    <RotateCcw size={14} /> Đặt lại bộ lọc
                  </button>
                </div>
              </div>
            )}
          </section>

          <div className="catalog-split">
            <section className="catalog-main" aria-label="Danh sách xe trống lịch">
              <div className="section-title-row">
                <h2>Xe trống lịch ({vehicles.length})</h2>
                <span>Đã loại trừ xe trùng lịch thuê & bảo dưỡng</span>
              </div>

              <Feedback loading={catalog.loading && !vehicles.length} />

              <div className="vehicle-grid">
                {vehicles.map((v) => {
                  const isSelected = selectedVehicle?.id === v.id;
                  return (
                    <article
                      key={v.id}
                      className={`vehicle-option ${isSelected ? "selected" : ""}`}
                      onClick={() => setSelectedVehicleId(v.id)}
                    >
                      <VehicleThumbnail vehicle={v} />
                      <div className="vehicle-card-body">
                        <div className="vehicle-card-header">
                          <div>
                            <h3>
                              {v.brand} {v.model} ({v.year})
                            </h3>
                          </div>
                          <span className="plate-pill">{v.plateNumber}</span>
                        </div>

                        <div className="vehicle-specs-row">
                          <span className="spec-chip">
                            <Users size={12} /> {v.seats} chỗ
                          </span>
                          <span className="spec-chip">{labels[v.transmission] ?? v.transmission}</span>
                          <span className="spec-chip">
                            <Fuel size={12} /> {labels[v.fuelType] ?? v.fuelType}
                          </span>
                          {v.dailyKmLimit && (
                            <span className="spec-chip">
                              <Gauge size={12} /> {v.dailyKmLimit}km/ngày
                            </span>
                          )}
                        </div>

                        <div className="vehicle-location-line" title={v.pickupAddress}>
                          <MapPin size={14} style={{ flexShrink: 0, color: "var(--brand)" }} />
                          <span>{v.pickupAddress}</span>
                        </div>

                        <div className="vehicle-card-footer">
                          <div className="vehicle-price-block">
                            <strong>{money(v.dailyRate)}/ngày</strong>
                            <small>
                              {money(v.hourlyRate)}/giờ · Cọc {money(v.securityDepositAmount)}
                            </small>
                          </div>
                          <div className="vehicle-card-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="secondary-button compact"
                              onClick={() => void inspectVehicleDetail(v)}
                            >
                              <Eye size={14} /> Chi tiết
                            </button>
                            <button
                              type="button"
                              className={isSelected ? "primary-button compact" : "secondary-button compact"}
                              onClick={() => setSelectedVehicleId(v.id)}
                            >
                              {isSelected ? (
                                <>
                                  <Check size={14} /> Đã chọn
                                </>
                              ) : (
                                "Chọn xe"
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {!catalog.loading && !vehicles.length && (
                <div className="surface-card empty-copy">
                  Không có xe trống lịch phù hợp bộ lọc trong khung giờ này. Hãy thử mở rộng thời gian hoặc
                  đổi phân khúc xe.
                </div>
              )}
            </section>

            <aside className="checkout-dock" aria-label="Bản đồ và tóm tắt đặt xe">
              <div className="dock-map-box">
                <MapCanvas
                  vehicles={vehicles}
                  selectedVehicleId={selectedVehicle?.id}
                  onSelectVehicle={setSelectedVehicleId}
                  pickup={
                    selectedVehicle
                      ? {
                          address: selectedVehicle.pickupAddress,
                          lat: Number(selectedVehicle.pickupLat),
                          lng: Number(selectedVehicle.pickupLng)
                        }
                      : null
                  }
                  delivery={pickupMethod === "DELIVERY" ? deliveryPoint : null}
                />
              </div>

              <form className="checkout-card live-form" onSubmit={bookRental} style={{ margin: 0 }}>
                {selectedVehicle ? (
                  <div className="selected-vehicle-banner">
                    <div>
                      <strong>
                        {selectedVehicle.brand} {selectedVehicle.model} ({selectedVehicle.plateNumber})
                      </strong>
                      <small>
                        {labels[selectedVehicle.ownershipType]} ·{" "}
                        {selectedVehicle.ownershipType === "PLATFORM"
                          ? "Duyệt tự động"
                          : "Chủ xe duyệt nhanh"}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => void inspectVehicleDetail(selectedVehicle)}
                    >
                      Thông số
                    </button>
                  </div>
                ) : (
                  <p className="muted-copy">Chọn một xe từ danh sách để tính giá & đặt thuê.</p>
                )}

                <div className="segmented-control" role="group" aria-label="Phương thức nhận xe">
                  <button
                    type="button"
                    className={pickupMethod === "SELF_PICKUP" ? "active" : ""}
                    onClick={() => setPickupMethod("SELF_PICKUP")}
                  >
                    Nhận tại bãi/nhà xe
                  </button>
                  <button
                    type="button"
                    disabled={selectedVehicle ? !selectedVehicle.supportsDelivery : false}
                    className={pickupMethod === "DELIVERY" ? "active" : ""}
                    onClick={() => setPickupMethod("DELIVERY")}
                  >
                    Giao xe tận nơi
                  </button>
                </div>

                {pickupMethod === "DELIVERY" && (
                  <AddressAutocomplete
                    label="Địa chỉ giao xe tận nơi"
                    value={deliveryPoint}
                    onChange={setDeliveryPoint}
                  />
                )}

                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={includeTripInsurance}
                    onChange={(e) => setIncludeTripInsurance(e.target.checked)}
                  />
                  <span>Bảo hiểm chuyến thuê (60.000đ/ngày, bảo vệ thân vỏ & tai nạn)</span>
                </label>

                <div className="promo-control">
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Mã giảm giá (vd: RENT10)"
                  />
                  <button
                    type="button"
                    className="secondary-button compact"
                    onClick={() => setAppliedPromo(promoCode.trim())}
                  >
                    <Sparkles size={15} /> Áp dụng
                  </button>
                </div>

                <div className="segmented-control payment-control" role="group" aria-label="Thanh toán">
                  {(
                    [
                      ["WALLET", "Ví GoRent"],
                      ["VIETQR", "VietQR"],
                      ["CASH", "Tiền mặt"]
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      type="button"
                      key={m}
                      className={paymentMethod === m ? "active" : ""}
                      onClick={() => setPaymentMethod(m)}
                    >
                      <CreditCard size={14} /> {label}
                    </button>
                  ))}
                </div>

                <Feedback error={quoteError} loading={quoteBusy} />

                {quote && (
                  <div className="booking-total">
                    <div>
                      <span>
                        Tiền thuê ({quote.duration.totalHours}h · {quote.duration.billableDays} ngày)
                      </span>
                      <strong>{money(quote.baseRentalFee)}</strong>
                    </div>
                    {quote.surchargeAmount > 0 && (
                      <div>
                        <span>Phụ phí cuối tuần / lễ</span>
                        <strong>{money(quote.surchargeAmount)}</strong>
                      </div>
                    )}
                    {quote.driverFee > 0 && (
                      <div>
                        <span>Phí tài xế riêng</span>
                        <strong>{money(quote.driverFee)}</strong>
                      </div>
                    )}
                    {quote.deliveryFee > 0 && (
                      <div>
                        <span>Phí giao xe ({quote.deliveryDistanceKm.toFixed(1)} km)</span>
                        <strong>{money(quote.deliveryFee)}</strong>
                      </div>
                    )}
                    <div>
                      <span>Phí nền tảng + Bảo hiểm</span>
                      <strong>{money(quote.platformServiceFee + quote.tripInsuranceFee)}</strong>
                    </div>
                    {quote.discountAmount > 0 && (
                      <div>
                        <span>Khuyến mãi {appliedPromo}</span>
                        <strong style={{ color: "var(--brand-strong)" }}>
                          −{money(quote.discountAmount)}
                        </strong>
                      </div>
                    )}
                    <div className="total-highlight">
                      <span>
                        Tổng tiền thuê dự kiến <small>(VAT {money(quote.vatAmount)})</small>
                      </span>
                      <strong>{money(quote.estimatedRentalTotal)}</strong>
                    </div>
                    <div className="deposit-highlight">
                      <span>
                        <ShieldCheck size={14} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                        Cọc thế chấp hoàn lại
                      </span>
                      <strong>{money(quote.securityDepositAmount)}</strong>
                    </div>
                  </div>
                )}

                {kycBlocked && (
                  <div
                    className="error-line"
                    style={{ margin: 0, justifyContent: "space-between", alignItems: "center" }}
                  >
                    <span>{kycWarningText}</span>
                    <button type="button" className="text-button" onClick={() => setTab("kyc")}>
                      Nộp KYC ngay
                    </button>
                  </div>
                )}

                <button
                  className="primary-button booking-submit"
                  disabled={submitBusy || !selectedVehicle || !quote || kycBlocked}
                >
                  Xác nhận đặt thuê xe {quote ? `(${money(quote.estimatedRentalTotal)})` : ""}
                </button>
              </form>
            </aside>
          </div>

          <CustomerGuideSections />
        </>
      )}

      {tab === "rentals" && (
        <CustomerRentalsTab
          rentals={rentals.data ?? []}
          displayedRental={displayedRental}
          onSelectRental={setSelectedRental}
          onAction={runRentalAction}
          busy={submitBusy}
          toIsoWithOffset={toIsoWithOffset}
        />
      )}

      {tab === "kyc" && <CustomerKycTab docs={docs.data ?? []} onSubmit={submitKyc} busy={submitBusy} />}

      {tab === "wallet" && wallet.data && (
        <CustomerWalletTab
          wallet={wallet.data}
          topUpAmount={topUpAmount}
          setTopUpAmount={setTopUpAmount}
          onTopUp={createTopUp}
          busy={submitBusy}
        />
      )}

      {inspectedVehicle && (
        <VehicleDetailModal
          vehicle={inspectedVehicle}
          selected={selectedVehicle?.id === inspectedVehicle.id}
          onSelect={() => setSelectedVehicleId(inspectedVehicle.id)}
          close={() => setInspectedVehicle(null)}
        />
      )}
    </div>
  );
}
