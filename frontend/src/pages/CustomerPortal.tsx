import { PortalDock } from "../components/PortalDock";
import { currentTrips } from "../services/tripPriority";
import { Car, CarFront, UserRound, BriefcaseBusiness, Wallet } from "lucide-react";
import { RentalHistory, WalletHistory } from "../components/HistoryPanels";
import { useEffect, useRef, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AddressInput } from "../components/AddressInput";
import { CustomerKycTab, CustomerRentalsTab } from "../components/CustomerAccountViews";
import { CustomerHomeView } from "../components/CustomerHomeView";
import { CustomerVehicleDetailView } from "../components/CustomerVehicleDetailView";
import { Feedback } from "../components/LiveUI";
import { PortalUserMenu } from "../components/PortalUserMenu";
import { PrivateDriverView } from "../components/PrivateDriverView";
import { SiteFooter } from "../components/SiteFooter";
import { apiRequest, mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import {
  POPULAR_HUB_CITIES,
  cleanLocationLabel,
  matchesVehicleLocation,
  normalizeLocationText
} from "../services/vehicleLocation";
import { resolveVehicleImage } from "../services/vehicleMedia";
import {
  money,
  labels,
  date,
  rentalVehicleTitle,
  type CustomerDocument,
  type CustomerWallet,
  type Page,
  type Point,
  type RentalBooking,
  type RentalQuote,
  type Vehicle,
  type VehicleType
} from "../types";

type CustomerTab = "home" | "search" | "detail" | "private-driver" | "rentals" | "kyc";

function defaultInputDateTime(hoursFromNow: number) {
  const target = new Date(Date.now() + hoursFromNow * 3_600_000 + 7 * 3_600_000);
  target.setUTCMinutes(0, 0, 0);
  return target.toISOString().slice(0, 16);
}

function toIsoWithOffset(localValue: string) {
  const date = new Date(`${localValue}:00+07:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

export function CustomerPortal() {
  const { auth } = useLive();
  const isAuthenticated = Boolean(auth?.user);
  const navigate = useNavigate();

  const [tab, setTab] = useState<CustomerTab>("home");

  // Search & Filter states
  const [rentalMode, setRentalMode] = useState<"SELF_DRIVE" | "WITH_DRIVER">("SELF_DRIVE");
  const [sourcePlatform, setSourcePlatform] = useState(true);
  const [sourcePartner, setSourcePartner] = useState(true);
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [transmissionFilter, setTransmissionFilter] = useState<"" | "AUTO" | "MANUAL">("");
  const [fuelFilter, setFuelFilter] = useState<"" | "GASOLINE" | "DIESEL" | "ELECTRIC">("");
  const [maxDailyRate, setMaxDailyRate] = useState<number>(10_000_000);
  const [sortBy, setSortBy] = useState<"RATING" | "PRICE_ASC" | "PRICE_DESC" | "YEAR_DESC">("RATING");
  const [policyFreeDelivery, setPolicyFreeDelivery] = useState(true);
  const [policyFreeCancel, setPolicyFreeCancel] = useState(true);
  const [policyNoMortgage, setPolicyNoMortgage] = useState(false);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [catalogPage, setCatalogPage] = useState(1);
  const [showLocationEdit, setShowLocationEdit] = useState(false);
  const [showScheduleEdit, setShowScheduleEdit] = useState(false);
  const [startAt, setStartAt] = useState(() => defaultInputDateTime(2));
  const [endAt, setEndAt] = useState(() => defaultInputDateTime(26));
  const [searchAddress, setSearchAddress] = useState<Point | null>({
    address: "TP. Hồ Chí Minh"
  });
  const [locationDraft, setLocationDraft] = useState("TP. Hồ Chí Minh");
  const [privatePickupPreset, setPrivatePickupPreset] = useState<Point | null>(null);

  function resetSidebarFilters() {
    setSourcePlatform(true);
    setSourcePartner(true);
    setVehicleTypeId("");
    setTransmissionFilter("");
    setFuelFilter("");
    setMaxDailyRate(10_000_000);
    setPolicyFreeDelivery(true);
    setPolicyFreeCancel(true);
    setPolicyNoMortgage(false);
  }

  function applyLocationQuery(rawAddress: string, coords?: { lat?: number; lng?: number }) {
    const cleaned = rawAddress.trim();
    if (!cleaned) {
      setSearchAddress(null);
      setLocationDraft("");
      return;
    }
    setSearchAddress({
      address: cleaned,
      ...(typeof coords?.lat === "number" ? { lat: coords.lat } : {}),
      ...(typeof coords?.lng === "number" ? { lng: coords.lng } : {})
    });
    setLocationDraft(cleaned);
  }

  // Vehicle Detail & Checkout states
  const [detailVehicleId, setDetailVehicleId] = useState<string | null>(null);
  const [preferredDriverId, setPreferredDriverId] = useState("");
  const [pickupMethod, setPickupMethod] = useState<"SELF_PICKUP" | "DELIVERY">("SELF_PICKUP");
  const [deliveryPoint, setDeliveryPoint] = useState<Point | null>(null);
  const [includeInsurance, setIncludeInsurance] = useState(true);
  const [promotionCode, setPromotionCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"WALLET" | "VIETQR" | "CASH">("VIETQR");
  const [quote, setQuote] = useState<RentalQuote | null>(null);
  const [quoteBusy, setQuoteBusy] = useState(false);

  // Selected active rental
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedRentalId, setSelectedRentalId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sourceFilter =
    sourcePlatform && !sourcePartner ? "PLATFORM" : !sourcePlatform && sourcePartner ? "PARTNER" : "";

  const activeLocationQuery = cleanLocationLabel(searchAddress?.address);
  const isAllRegionsQuery =
    !activeLocationQuery ||
    ["tat ca", "tat ca khu vuc", "toan quoc"].includes(normalizeLocationText(activeLocationQuery));

  // Resources
  const typesRes = useResource<VehicleType[]>("/vehicle-types");
  const searchParams = useMemo(() => {
    const p = new URLSearchParams({
      pickupAt: toIsoWithOffset(startAt),
      returnAt: toIsoWithOffset(endAt),
      limit: "200"
    });
    if (sourceFilter) p.set("ownershipType", sourceFilter);
    if (vehicleTypeId) p.set("vehicleTypeId", vehicleTypeId);
    if (!isAllRegionsQuery) p.set("location", activeLocationQuery);
    return p.toString();
  }, [startAt, endAt, sourceFilter, vehicleTypeId, activeLocationQuery, isAllRegionsQuery]);

  const vehiclesRes = useResource<Page<Vehicle>>(
    startAt && endAt ? `/vehicles/available?${searchParams}` : null
  );

  const detailRes = useResource<Vehicle>(
    detailVehicleId && startAt && endAt
      ? `/vehicles/${detailVehicleId}?pickupAt=${encodeURIComponent(
          toIsoWithOffset(startAt)
        )}&returnAt=${encodeURIComponent(toIsoWithOffset(endAt))}`
      : detailVehicleId
        ? `/vehicles/${detailVehicleId}`
        : null
  );

  const rentalsRes = useResource<RentalBooking[]>(isAuthenticated ? "/rentals?as=customer" : null);
  const docsRes = useResource<CustomerDocument[]>(isAuthenticated ? "/customers/me/documents" : null);
  const walletRes = useResource<CustomerWallet>(isAuthenticated ? "/customers/me/wallet" : null);

  const vehicles = useMemo(() => vehiclesRes.data?.items ?? [], [vehiclesRes.data]);
  const vehicleTypes = useMemo(() => typesRes.data ?? [], [typesRes.data]);
  const rentals = useMemo(() => rentalsRes.data ?? [], [rentalsRes.data]);
  const ongoing = useMemo(() => currentTrips(rentals), [rentals]);
  const nextTrip = ongoing[0];

  const locationVehicles = useMemo(() => {
    if (isAllRegionsQuery) return vehicles;
    return vehicles.filter((v) => matchesVehicleLocation(v.pickupAddress, searchAddress?.address));
  }, [vehicles, searchAddress?.address, isAllRegionsQuery]);

  const filteredCatalog = useMemo(() => {
    const list = locationVehicles.filter((v) => {
      if (!sourcePlatform && !sourcePartner) return false;
      if (Number(v.dailyRate) > maxDailyRate) return false;
      if (transmissionFilter && v.transmission !== transmissionFilter) return false;
      if (fuelFilter && v.fuelType !== fuelFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "PRICE_ASC") return Number(a.dailyRate) - Number(b.dailyRate);
      if (sortBy === "PRICE_DESC") return Number(b.dailyRate) - Number(a.dailyRate);
      if (sortBy === "YEAR_DESC") return Number(b.year || 2024) - Number(a.year || 2024);
      return Number(b.ratingAvg ?? 0) - Number(a.ratingAvg ?? 0);
    });
  }, [locationVehicles, sourcePlatform, sourcePartner, maxDailyRate, transmissionFilter, fuelFilter, sortBy]);

  const rentalDaysCount = useMemo(() => {
    const startMs = new Date(`${startAt}:00+07:00`).getTime();
    const endMs = new Date(`${endAt}:00+07:00`).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 1;
    return Math.max(1, Math.ceil((endMs - startMs) / 86_400_000));
  }, [startAt, endAt]);

  const PAGE_SIZE = 6;
  const totalCatalogPages = Math.max(1, Math.ceil(filteredCatalog.length / PAGE_SIZE));
  const pagedCatalog = useMemo(
    () => filteredCatalog.slice((catalogPage - 1) * PAGE_SIZE, catalogPage * PAGE_SIZE),
    [filteredCatalog, catalogPage]
  );

  useEffect(() => {
    setCatalogPage(1);
  }, [
    searchAddress?.address,
    sourcePlatform,
    sourcePartner,
    vehicleTypeId,
    maxDailyRate,
    transmissionFilter,
    fuelFilter,
    sortBy
  ]);

  useEffect(() => {
    if (!selectedRentalId && rentals.length > 0) {
      setSelectedRentalId(nextTrip?.id ?? rentals[0].id);
    }
  }, [rentals, selectedRentalId, nextTrip]);

  const activeRental = useResource<RentalBooking>(
    isAuthenticated && selectedRentalId ? `/rentals/${selectedRentalId}` : null
  );

  const quoteRequest = useRef(0);
  async function calculateQuote(targetVehicleId?: string) {
    const vId = targetVehicleId ?? detailVehicleId;
    const request = ++quoteRequest.current;
    setQuote(null);
    if (
      !vId ||
      !startAt ||
      !endAt ||
      (pickupMethod === "DELIVERY" && (!deliveryPoint || deliveryPoint.address.trim().length < 3))
    ) {
      setQuoteBusy(false);
      return;
    }
    setQuoteBusy(true);
    setError("");
    try {
      const hasDest = Boolean(deliveryPoint && deliveryPoint.address.trim().length >= 3);
      const q = await apiRequest<RentalQuote>("/rentals/estimate", {
        method: "POST",
        body: JSON.stringify({
          vehicleId: vId,
          pickupAt: toIsoWithOffset(startAt),
          returnAt: toIsoWithOffset(endAt),
          rentalMode,
          ...(rentalMode === "WITH_DRIVER" && preferredDriverId ? { preferredDriverId } : {}),
          pickupMethod,
          ...(pickupMethod === "DELIVERY" && hasDest ? { deliveryPoint } : {}),
          ...(promotionCode.trim() ? { promotionCode: promotionCode.trim().toUpperCase() } : {}),
          includeTripInsurance: includeInsurance
        })
      });
      if (request === quoteRequest.current) setQuote(q);
    } catch (err) {
      if (request === quoteRequest.current) setError((err as Error).message);
    } finally {
      if (request === quoteRequest.current) setQuoteBusy(false);
    }
  }

  useEffect(() => {
    setQuote(null);
    setQuoteBusy(false);
    if (tab !== "detail" || !detailVehicleId) return;
    const timer = window.setTimeout(() => {
      void calculateQuote(detailVehicleId);
    }, 250);
    const invalidate = () => {
      quoteRequest.current += 1;
    };
    return () => {
      invalidate();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tab,
    detailVehicleId,
    rentalMode,
    preferredDriverId,
    pickupMethod,
    startAt,
    endAt,
    includeInsurance,
    deliveryPoint,
    promotionCode
  ]);

  async function submitVehicleBooking(e: FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (!detailVehicleId || !quote || quoteBusy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const hasDest = Boolean(deliveryPoint && deliveryPoint.address.trim().length >= 3);
      const created = await mutate<RentalBooking>("/rentals", {
        vehicleId: detailVehicleId,
        pickupAt: toIsoWithOffset(startAt),
        returnAt: toIsoWithOffset(endAt),
        rentalMode,
        ...(rentalMode === "WITH_DRIVER" && preferredDriverId ? { preferredDriverId } : {}),
        pickupMethod,
        ...(pickupMethod === "DELIVERY" && hasDest ? { deliveryPoint } : {}),
        ...(promotionCode.trim() ? { promotionCode: promotionCode.trim().toUpperCase() } : {}),
        includeTripInsurance: includeInsurance,
        paymentMethod
      });
      setNotice(
        `Đã tạo đơn thuê #${created.bookingCode}! Vui lòng thanh toán VietQR hoặc kiểm tra chi tiết.`
      );
      setSelectedRentalId(created.id);
      setTab("rentals");
      await rentalsRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRentalAction(path: string, payload: unknown, okMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(path, payload);
      setNotice(okMessage);
      await Promise.all([rentalsRes.reload(), activeRental.reload(), walletRes.reload()]);
    } catch (err) {
      setError((err as Error).message);
      await Promise.all([rentalsRes.reload(), activeRental.reload()]);
    } finally {
      setBusy(false);
    }
  }

  async function handleKycSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const file = fd.get("documentFile");
      if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024)
        throw new Error("Chọn tệp giấy tờ từ 1 byte đến 10 MB.");
      const { uploadUrl } = await mutate<{ uploadUrl: string }>("/customers/me/documents/upload-url", {
        type: String(fd.get("type")),
        documentNumber: String(fd.get("documentNumber")).trim(),
        ...(fd.get("licenseClass")
          ? { licenseClass: String(fd.get("licenseClass")).trim().toUpperCase() }
          : {}),
        ...(fd.get("expiresAt") ? { expiresAt: new Date(String(fd.get("expiresAt"))).toISOString() } : {}),
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size
      });
      if (
        !uploadUrl ||
        !(
          await fetch(uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": file.type, "If-None-Match": "*" },
            body: file
          })
        ).ok
      )
        throw new Error("Chưa tải được tệp lên kho. Vui lòng thử lại.");
      form.reset();
      setNotice("Đã gửi hồ sơ xác minh (KYC)! Quản trị viên sẽ thẩm định trong ít phút.");
      await docsRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function openDetail(vehicleId: string) {
    setDeliveryPoint(null);
    setPreferredDriverId("");
    setDetailVehicleId(vehicleId);
    setTab("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function requireAuthTab(nextTab: CustomerTab) {
    if (!isAuthenticated && (nextTab === "rentals" || nextTab === "kyc")) {
      navigate("/login");
      return;
    }
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface pb-20 xl:pb-0">
      {/* FIXED FROSTED HEADER MATCHING STITCH */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="h-20 w-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => requireAuthTab("home")}
            className="flex items-center gap-3 text-left cursor-pointer shrink-0 whitespace-nowrap"
          >
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-sm shrink-0">
              <CarFront size={22} className="text-secondary-fixed" aria-hidden />
            </div>
            <div className="flex flex-col">
              <span className="font-title-lg text-title-lg tracking-tight text-on-surface leading-tight whitespace-nowrap">
                GoRent<span className="hidden sm:inline text-secondary font-bold ml-1">Prestige</span>
              </span>
              <span className="hidden sm:block font-label-sm text-[9px] text-on-surface-variant uppercase tracking-widest leading-none whitespace-nowrap">
                Dịch vụ thuê xe
              </span>
            </div>
          </button>

          <nav className="hidden xl:flex items-center justify-center gap-1.5 whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                setRentalMode("SELF_DRIVE");
                setTab("search");
              }}
              className={`px-3.5 py-2 font-label-md text-label-md rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                (tab === "search" || tab === "detail") && rentalMode === "SELF_DRIVE"
                  ? "text-secondary font-bold bg-surface-container-high"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Thuê xe tự lái
            </button>
            <button
              type="button"
              onClick={() => {
                setRentalMode("WITH_DRIVER");
                setTab("search");
              }}
              className={`px-3.5 py-2 font-label-md text-label-md rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                (tab === "search" || tab === "detail") && rentalMode === "WITH_DRIVER"
                  ? "text-secondary font-bold bg-surface-container-high"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Xe có tài xế
            </button>
            <button
              type="button"
              onClick={() => setTab("private-driver")}
              className={`px-3.5 py-2 font-label-md text-label-md rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                tab === "private-driver"
                  ? "bg-secondary-container text-on-secondary-container font-bold"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              <UserRound size={16} aria-hidden />
              <span>Tài xế riêng</span>
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => requireAuthTab("rentals")}
              className={`hidden xl:flex items-center gap-2 px-3.5 py-2 rounded-xl font-label-md text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === "rentals"
                  ? "bg-primary-container text-secondary-fixed font-bold"
                  : "bg-surface-container hover:bg-surface-container-high text-on-surface"
              }`}
            >
              <BriefcaseBusiness size={18} className="text-secondary" aria-hidden />
              <span>Chuyến đi của tôi ({ongoing.length})</span>
            </button>

            <button
              type="button"
              onClick={() => requireAuthTab("kyc")}
              className={`hidden xl:flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-label-md text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === "kyc"
                  ? "bg-primary-container text-secondary-fixed font-bold"
                  : "bg-surface-container hover:bg-surface-container-high text-on-surface"
              }`}
            >
              <Wallet size={18} className="text-secondary" aria-hidden />
              <span>Xác minh (KYC) và ví</span>
            </button>

            <PortalUserMenu variant="compact" />
          </div>
        </div>
      </header>
      <PortalDock
        customer
        tab={tab}
        items={[
          {
            label: "Tự lái",
            icon: Car,
            active: ["search", "detail"].includes(tab) && rentalMode === "SELF_DRIVE",
            open: () => {
              setRentalMode("SELF_DRIVE");
              requireAuthTab("search");
            }
          },
          {
            label: "Có tài xế",
            icon: CarFront,
            active: ["search", "detail"].includes(tab) && rentalMode === "WITH_DRIVER",
            open: () => {
              setRentalMode("WITH_DRIVER");
              requireAuthTab("search");
            }
          },
          {
            label: "Tài xế riêng",
            icon: UserRound,
            active: tab === "private-driver",
            open: () => requireAuthTab("private-driver")
          },
          {
            label: "Chuyến đi",
            icon: BriefcaseBusiness,
            active: tab === "rentals",
            open: () => requireAuthTab("rentals"),
            count: ongoing.length
          },
          { label: "Hồ sơ và ví", icon: Wallet, active: tab === "kyc", open: () => requireAuthTab("kyc") }
        ]}
      />

      <main className="w-full pt-20 flex-1">
        {(notice || error) && (
          <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-4 space-y-2">
            {notice && <p className="inline-success">{notice}</p>}
            <Feedback error={error} />
          </div>
        )}

        {tab === "home" && nextTrip && (
          <div className="bg-slate-900 text-white">
            <button
              type="button"
              className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3 text-left px-5 py-3"
              onClick={() => {
                setSelectedRentalId(nextTrip.id);
                requireAuthTab("rentals");
              }}
            >
              <span className="min-w-0">
                <strong className="block text-amber-200 text-sm">
                  {labels[nextTrip.status]} · {nextTrip.bookingCode}
                </strong>
                <span className="block truncate text-sm">
                  {rentalVehicleTitle(nextTrip)} · {date(nextTrip.pickupAt)}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold">Xem chuyến →</span>
            </button>
          </div>
        )}
        {tab === "home" && (
          <CustomerHomeView
            vehicles={vehicles}
            vehicleTypes={vehicleTypes}
            defaultStartAt={startAt}
            defaultEndAt={endAt}
            onExploreCatalog={(filters) => {
              if (filters?.rentalMode) setRentalMode(filters.rentalMode);
              if (filters?.vehicleTypeId !== undefined) setVehicleTypeId(filters.vehicleTypeId);
              if (filters?.address !== undefined) {
                setSearchAddress(filters.address);
                setLocationDraft(filters.address?.address ?? "");
              }
              if (filters?.startAt) setStartAt(filters.startAt);
              if (filters?.endAt) setEndAt(filters.endAt);
              setTab("search");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onOpenPrivateDriver={(preset) => {
              if (preset?.pickup) setPrivatePickupPreset(preset.pickup);
              setTab("private-driver");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onSelectVehicle={openDetail}
          />
        )}

        {/* TAB 2: CATALOG SEARCH & MAP (Stitch KH-03 exact structure) */}
        {tab === "search" && (
          <div className="flex flex-col w-full bg-surface">
            {/* Sticky Search Strip / Top Filter Dock */}
            <section className="relative lg:sticky lg:top-20 z-30 bg-surface/90 backdrop-blur-xl shadow-sm px-4 lg:px-10 py-3.5 transition-all">
              <div className="max-w-7xl mx-auto flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
                {/* Primary Inputs Group */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 flex-1 items-center">
                  {/* Location Picker */}
                  <div className="md:col-span-4 relative">
                    <button
                      type="button"
                      onClick={() => {
                        setLocationDraft(searchAddress?.address ?? "");
                        setShowLocationEdit((v) => !v);
                        setShowScheduleEdit(false);
                      }}
                      className="w-full text-left bg-surface-container-lowest rounded-xl p-2.5 flex items-center gap-3 shadow-sm hover:shadow transition-shadow cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-secondary shrink-0">
                        <span className="material-symbols-outlined text-[20px]">location_on</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                          Địa điểm nhận xe
                        </span>
                        <div className="flex items-center justify-between">
                          <span className="font-title-md text-title-md text-on-surface truncate">
                            {searchAddress?.address || "Tất cả khu vực"}
                          </span>
                          <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                            unfold_more
                          </span>
                        </div>
                      </div>
                    </button>
                    {showLocationEdit && (
                      <div
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            applyLocationQuery(locationDraft);
                            setShowLocationEdit(false);
                          }
                        }}
                        className="absolute left-0 top-full mt-2 w-full sm:w-96 bg-surface-container-lowest rounded-xl p-4 shadow-xl border border-outline-variant/30 z-50 space-y-3"
                      >
                        <AddressInput
                          label="Nhập tỉnh/thành phố hoặc quận/huyện"
                          placeholder="Ví dụ: Hà Nội, TP. Hồ Chí Minh, Đà Nẵng..."
                          value={locationDraft ? { address: locationDraft } : null}
                          onChange={(pt) => {
                            setLocationDraft(pt?.address ?? "");
                          }}
                          required={false}
                        />
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                            Khu vực phổ biến
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {POPULAR_HUB_CITIES.map((city) => {
                              const isActive =
                                normalizeLocationText(locationDraft) === normalizeLocationText(city.label);
                              return (
                                <button
                                  key={city.label}
                                  type="button"
                                  onClick={() => {
                                    applyLocationQuery(city.label, { lat: city.lat, lng: city.lng });
                                    setShowLocationEdit(false);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    isActive
                                      ? "bg-primary text-secondary-fixed"
                                      : "bg-surface-container-low text-on-surface hover:bg-surface-container"
                                  }`}
                                >
                                  {city.label}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setSearchAddress(null);
                                setLocationDraft("");
                                setShowLocationEdit(false);
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
                            >
                              Tất cả khu vực
                            </button>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              applyLocationQuery(locationDraft);
                              setShowLocationEdit(false);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-primary text-secondary-fixed text-xs font-bold cursor-pointer"
                          >
                            Xong
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Schedule / Date & Time Selector */}
                  <div className="md:col-span-5 relative">
                    <button
                      type="button"
                      onClick={() => {
                        setShowScheduleEdit((v) => !v);
                        setShowLocationEdit(false);
                      }}
                      className="w-full text-left bg-surface-container-lowest rounded-xl p-2.5 flex items-center gap-3 shadow-sm hover:shadow transition-shadow cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-secondary shrink-0">
                        <span className="material-symbols-outlined text-[20px]">calendar_month</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                            Thời gian thuê
                          </span>
                          <span className="font-label-sm text-label-sm text-secondary font-semibold bg-secondary-fixed/30 px-2 py-0.5 rounded-full">
                            {rentalDaysCount} ngày
                          </span>
                        </div>
                        <div className="font-title-md text-title-md text-on-surface truncate">
                          {[startAt, endAt]
                            .map((value) => value.replace(/^\d{4}-(\d{2})-(\d{2})T/, "$2/$1 "))
                            .join(" → ")}
                        </div>
                      </div>
                    </button>
                    {showScheduleEdit && (
                      <div className="absolute left-0 top-full mt-2 w-full sm:w-96 bg-surface-container-lowest rounded-xl p-4 shadow-xl border border-outline-variant/30 z-50 space-y-3">
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold uppercase text-on-surface-variant">
                            Nhận xe
                          </span>
                          <input
                            type="datetime-local"
                            value={startAt}
                            onChange={(e) => setStartAt(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-surface-container-low text-xs text-on-surface"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold uppercase text-on-surface-variant">
                            Trả xe
                          </span>
                          <input
                            type="datetime-local"
                            value={endAt}
                            onChange={(e) => setEndAt(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-surface-container-low text-xs text-on-surface"
                          />
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setShowScheduleEdit(false)}
                            className="px-3 py-1 rounded-lg bg-primary text-secondary-fixed text-xs font-bold cursor-pointer"
                          >
                            Áp dụng
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Service Sub-mode Tabs */}
                  <div className="md:col-span-3 bg-surface-container-low p-1 rounded-xl hidden md:flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setRentalMode("SELF_DRIVE")}
                      className={`flex-1 py-2 px-2 text-center rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                        rentalMode === "SELF_DRIVE"
                          ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Tự lái
                    </button>
                    <button
                      type="button"
                      onClick={() => setRentalMode("WITH_DRIVER")}
                      className={`flex-1 py-2 px-2 text-center rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                        rentalMode === "WITH_DRIVER"
                          ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Có tài xế
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("private-driver")}
                      className="flex-1 py-2 px-1 text-center rounded-lg text-on-surface-variant hover:text-on-surface font-label-md text-label-md transition-all truncate cursor-pointer"
                    >
                      Tài xế riêng
                    </button>
                  </div>
                </div>

                {/* Action Cluster: Re-search CTA */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    className="lg:hidden flex-1 p-3 rounded-xl bg-surface-container font-semibold"
                    aria-expanded={filtersOpen}
                    aria-controls="fleet-filters"
                    onClick={() => setFiltersOpen(!filtersOpen)}
                  >
                    {filtersOpen ? "Ẩn bộ lọc" : "Bộ lọc nâng cao"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (showLocationEdit) {
                        applyLocationQuery(locationDraft);
                        setShowLocationEdit(false);
                      }
                      void vehiclesRes.reload();
                    }}
                    className="px-6 py-3 rounded-xl bg-primary text-secondary-fixed hover:bg-inverse-surface active:scale-[0.98] font-title-md text-title-md flex items-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">search</span>
                    <span>Tìm lại</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Main Exploration Workspace: 12-Column Responsive Layout */}
            <div className="max-w-7xl mx-auto px-4 lg:px-10 py-8 w-full">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* LEFT COLUMN: ADVANCED FILTER RAIL (3 cols / 25%) */}
                <aside
                  id="fleet-filters"
                  className={`lg:col-span-3 min-w-0 ${filtersOpen ? "flex" : "hidden"} lg:flex flex-col gap-6`}
                >
                  <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm space-y-6">
                    {/* Filter Header */}
                    <div className="flex items-center justify-between pb-3">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-secondary text-[22px]">tune</span>
                        <h2 className="font-title-lg text-title-lg text-on-surface">Bộ lọc nâng cao</h2>
                      </div>
                      <button
                        type="button"
                        onClick={resetSidebarFilters}
                        className="font-label-sm text-label-sm text-secondary hover:underline uppercase tracking-wider cursor-pointer"
                      >
                        Xóa tất cả
                      </button>
                    </div>

                    {/* Section: Fleet Source (Nguồn phương tiện) */}
                    <div className="space-y-3 pt-2">
                      <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider block">
                        Nguồn phương tiện
                      </span>
                      <div className="space-y-2.5">
                        <label className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={sourcePlatform}
                            onChange={(e) => setSourcePlatform(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-0 cursor-pointer accent-primary"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-title-md text-title-md text-on-surface">Xe công ty</span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-secondary-fixed/50 text-on-secondary-fixed text-[10px] font-bold tracking-tight">
                                <span className="material-symbols-outlined text-[11px]">verified</span>
                                SÀN
                              </span>
                            </div>
                            <p className="font-body-sm text-body-sm text-on-surface-variant">
                              Xe công ty quản lý, bảo dưỡng khắt khe
                            </p>
                          </div>
                        </label>

                        <label className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={sourcePartner}
                            onChange={(e) => setSourcePartner(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-0 cursor-pointer accent-primary"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-title-md text-title-md text-on-surface">Xe đối tác</span>
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[10px] font-bold">
                                KIỂM DUYỆT
                              </span>
                            </div>
                            <p className="font-body-sm text-body-sm text-on-surface-variant">
                              Xe đối tác cá nhân &amp; doanh nghiệp uy tín
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Section: Vehicle Categories & Segments */}
                    <div className="space-y-3 pt-2">
                      <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider block">
                        Phân khúc &amp; Loại xe
                      </span>
                      <div className="space-y-2">
                        {vehicleTypes.map((t) => {
                          const checked = vehicleTypeId === t.id;
                          const count = vehicles.filter((v) => v.vehicleType.id === t.id).length;
                          return (
                            <label
                              key={t.id}
                              className={`flex items-center justify-between p-2 rounded-lg transition-colors cursor-pointer ${
                                checked ? "bg-surface-container-low" : "hover:bg-surface-container-low"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => setVehicleTypeId(checked ? "" : t.id)}
                                  className="w-4 h-4 rounded accent-primary cursor-pointer"
                                />
                                <span
                                  className={`font-body-md text-body-md text-on-surface truncate ${
                                    checked ? "font-semibold" : ""
                                  }`}
                                >
                                  {t.name} ({t.capacity} chỗ)
                                </span>
                              </div>
                              <span
                                className={`font-label-sm text-label-sm ${
                                  checked ? "text-secondary font-bold" : "text-on-surface-variant"
                                }`}
                              >
                                {count}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section: Daily Price Slider Range */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                          Khoảng giá / ngày
                        </span>
                        <span className="font-label-md text-label-md text-secondary font-bold">
                          Tối đa {(maxDailyRate / 1_000_000).toFixed(1).replace(".0", "")} Tr
                        </span>
                      </div>
                      <div className="space-y-2">
                        <input
                          type="range"
                          min={600_000}
                          max={10_000_000}
                          step={200_000}
                          value={maxDailyRate}
                          onChange={(e) => setMaxDailyRate(Number(e.target.value))}
                          className="w-full accent-primary h-1.5 bg-surface-container rounded-lg cursor-pointer"
                        />
                        <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant">
                          <span>600.000 đ</span>
                          <span>5.000.000 đ</span>
                          <span>10.000.000 đ</span>
                        </div>
                      </div>
                      <div className="bg-surface-container-low p-2.5 rounded-lg flex items-center justify-between">
                        <div className="text-left">
                          <span className="block text-[11px] text-on-surface-variant">Từ</span>
                          <span className="font-title-md text-title-md text-on-surface font-semibold">
                            600K
                          </span>
                        </div>
                        <span className="material-symbols-outlined text-on-surface-variant text-[16px]">
                          arrow_forward
                        </span>
                        <div className="text-right">
                          <span className="block text-[11px] text-on-surface-variant">Đến</span>
                          <span className="font-title-md text-title-md text-secondary font-bold">
                            {Math.round(maxDailyRate / 1000).toLocaleString("vi-VN")}K / ngày
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Section: Transmission (Hộp số truyền động) */}
                    <div className="space-y-3 pt-2">
                      <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider block">
                        Hộp số truyền động
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setTransmissionFilter(transmissionFilter === "AUTO" ? "" : "AUTO")}
                          className={`p-2.5 rounded-xl text-center cursor-pointer flex flex-col items-center gap-1 transition-all ${
                            transmissionFilter === "AUTO"
                              ? "bg-surface-container-low ring-1 ring-primary"
                              : "bg-surface-container-lowest hover:bg-surface-container-low"
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-[20px] ${
                              transmissionFilter === "AUTO" ? "text-primary" : "text-on-surface-variant"
                            }`}
                          >
                            auto_transmission
                          </span>
                          <span
                            className={`font-label-md text-label-md ${
                              transmissionFilter === "AUTO"
                                ? "text-on-surface font-semibold"
                                : "text-on-surface-variant"
                            }`}
                          >
                            Số tự động (AT)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTransmissionFilter(transmissionFilter === "MANUAL" ? "" : "MANUAL")
                          }
                          className={`p-2.5 rounded-xl text-center cursor-pointer flex flex-col items-center gap-1 transition-all ${
                            transmissionFilter === "MANUAL"
                              ? "bg-surface-container-low ring-1 ring-primary"
                              : "bg-surface-container-lowest hover:bg-surface-container-low"
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-[20px] ${
                              transmissionFilter === "MANUAL" ? "text-primary" : "text-on-surface-variant"
                            }`}
                          >
                            settings
                          </span>
                          <span
                            className={`font-label-md text-label-md ${
                              transmissionFilter === "MANUAL"
                                ? "text-on-surface font-semibold"
                                : "text-on-surface-variant"
                            }`}
                          >
                            Số sàn (MT)
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Section: Fuel Type (Nhiên liệu) */}
                    <div className="space-y-3 pt-2">
                      <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider block">
                        Nhiên liệu
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFuelFilter(fuelFilter === "GASOLINE" ? "" : "GASOLINE")}
                          className={`py-2 px-2 rounded-lg text-center cursor-pointer font-label-sm text-label-sm flex items-center justify-center gap-1 transition-colors ${
                            fuelFilter === "GASOLINE"
                              ? "bg-surface-container text-on-surface font-semibold"
                              : "bg-surface-container-low hover:bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] text-secondary">
                            local_gas_station
                          </span>
                          Xăng
                        </button>
                        <button
                          type="button"
                          onClick={() => setFuelFilter(fuelFilter === "DIESEL" ? "" : "DIESEL")}
                          className={`py-2 px-2 rounded-lg text-center cursor-pointer font-label-sm text-label-sm flex items-center justify-center gap-1 transition-colors ${
                            fuelFilter === "DIESEL"
                              ? "bg-surface-container text-on-surface font-semibold"
                              : "bg-surface-container-low hover:bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]">oil_barrel</span>
                          Dầu
                        </button>
                        <button
                          type="button"
                          onClick={() => setFuelFilter(fuelFilter === "ELECTRIC" ? "" : "ELECTRIC")}
                          className={`py-2 px-2 rounded-lg text-center cursor-pointer font-label-sm text-label-sm flex items-center justify-center gap-1 transition-colors ${
                            fuelFilter === "ELECTRIC"
                              ? "bg-surface-container text-on-surface font-semibold"
                              : "bg-surface-container-low hover:bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] text-on-tertiary-container">
                            electric_bolt
                          </span>
                          Điện EV
                        </button>
                      </div>
                    </div>

                    {/* Section: Handover & Guarantee Preferences */}
                    <div className="space-y-3 pt-2">
                      <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider block">
                        Chính sách ưu tiên
                      </span>
                      <div className="space-y-2">
                        <label className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer">
                          <input
                            type="checkbox"
                            checked={policyFreeDelivery}
                            onChange={(e) => setPolicyFreeDelivery(e.target.checked)}
                            className="w-4 h-4 rounded accent-primary"
                          />
                          <span className="font-body-sm text-body-sm text-on-surface">
                            Giao xe tận nơi miễn phí 5km
                          </span>
                        </label>
                        <label className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer">
                          <input
                            type="checkbox"
                            checked={policyFreeCancel}
                            onChange={(e) => setPolicyFreeCancel(e.target.checked)}
                            className="w-4 h-4 rounded accent-primary"
                          />
                          <span className="font-body-sm text-body-sm text-on-surface">
                            Miễn phí hoàn hủy trước 48h
                          </span>
                        </label>
                        <label className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer">
                          <input
                            type="checkbox"
                            checked={policyNoMortgage}
                            onChange={(e) => setPolicyNoMortgage(e.target.checked)}
                            className="w-4 h-4 rounded accent-primary"
                          />
                          <span className="font-body-sm text-body-sm text-on-surface">
                            Không cần thế chấp tài sản lớn
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Concierge Hotline Callout Box */}
                  <div className="bg-surface-container rounded-xl p-5 flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-primary text-secondary-fixed flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]">phone_in_talk</span>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-title-md text-title-md text-on-surface">Cần xe gấp theo đoàn?</h4>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Chuyên viên hỗ trợ chuẩn bị xe chỉ trong 30 phút.
                      </p>
                      <a
                        href="tel:19008899"
                        className="inline-block font-label-md text-label-md text-secondary font-bold pt-1 hover:underline"
                      >
                        1900 8899 (Phím 1)
                      </a>
                    </div>
                  </div>
                </aside>

                {/* RIGHT COLUMN: FLEET GRID (9 cols / 75%) */}
                <section className="lg:col-span-9 min-w-0 flex flex-col gap-6">
                  {/* Results Bar: Count + Dynamic Sorter */}
                  <div className="bg-surface-container-lowest rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-secondary" />
                      <span className="font-title-md text-title-md text-on-surface">
                        Tìm thấy{" "}
                        <strong className="text-secondary font-headline-sm">{filteredCatalog.length}</strong>{" "}
                        phương tiện phù hợp tại{" "}
                        <span className="underline decoration-secondary/40 underline-offset-4">
                          {searchAddress?.address || "Tất cả khu vực"}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:self-center">
                      <span className="font-body-sm text-body-sm text-on-surface-variant whitespace-nowrap">
                        Sắp xếp theo:
                      </span>
                      <div className="relative min-w-0 max-w-full">
                        <select
                          aria-label="Sắp xếp xe"
                          value={sortBy}
                          onChange={(e) =>
                            setSortBy(e.target.value as "RATING" | "PRICE_ASC" | "PRICE_DESC" | "YEAR_DESC")
                          }
                          className="max-w-full appearance-none bg-surface-container-low text-on-surface font-label-md text-label-md rounded-xl pl-3 pr-8 py-2 focus:outline-none cursor-pointer"
                        >
                          <option value="RATING">Đánh giá cao nhất</option>
                          <option value="PRICE_ASC">Giá: Thấp đến cao</option>
                          <option value="PRICE_DESC">Giá: Cao đến thấp</option>
                          <option value="YEAR_DESC">Xe đời mới nhất</option>
                        </select>
                        <span className="material-symbols-outlined absolute right-2 top-2.5 text-on-surface-variant pointer-events-none text-[18px]">
                          keyboard_arrow_down
                        </span>
                      </div>
                    </div>
                  </div>

                  <Feedback error={vehiclesRes.error} loading={vehiclesRes.loading && !vehicles.length} />

                  {!vehiclesRes.loading && filteredCatalog.length === 0 ? (
                    <div className="bg-surface-container-lowest rounded-2xl p-10 text-center shadow-sm space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-secondary-fixed/40 text-secondary flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-[30px]">
                          {locationVehicles.length === 0 && !vehicleTypeId ? "location_off" : "search_off"}
                        </span>
                      </div>
                      {locationVehicles.length === 0 && !vehicleTypeId ? (
                        <>
                          <h3 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                            Hiện tại chưa hỗ trợ khu vực{" "}
                            {activeLocationQuery ? `"${activeLocationQuery}"` : "này"}
                          </h3>
                          <p className="font-body-md text-body-md text-on-surface-variant max-w-lg mx-auto">
                            GoRent hiện đang phục vụ đội xe chính thức tại TP. Hồ Chí Minh, Hà Nội, Đà Nẵng,
                            Nha Trang và Phú Quốc. Vui lòng chọn khu vực hỗ trợ bên dưới.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                            {POPULAR_HUB_CITIES.map((city) => (
                              <button
                                key={city.label}
                                type="button"
                                onClick={() =>
                                  applyLocationQuery(city.label, { lat: city.lat, lng: city.lng })
                                }
                                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-primary hover:text-on-primary text-on-surface text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {city.label}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <>
                          <h3 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                            {vehicleTypeId && locationVehicles.length === 0
                              ? `Hiện tại khu vực ${activeLocationQuery || "này"} chưa có xe thuộc phân khúc đã chọn`
                              : `Không có xe khớp bộ lọc hiện tại tại ${activeLocationQuery || "khu vực này"}`}
                          </h3>
                          <p className="font-body-md text-body-md text-on-surface-variant">
                            Bạn có thể đặt lại bộ lọc hoặc thử chọn khu vực khác đang phục vụ.
                          </p>
                          <button
                            type="button"
                            onClick={resetSidebarFilters}
                            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                          >
                            Xóa tất cả bộ lọc
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {pagedCatalog.map((v) => {
                      const img = resolveVehicleImage(v);
                      const isFav = Boolean(favorites[v.id]);
                      return (
                        <article
                          key={v.id}
                          className="group bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col"
                        >
                          {/* Media Viewport */}
                          <div className="relative h-48 w-full bg-surface-container-high overflow-hidden">
                            <img
                              src={img}
                              alt={`${v.brand} ${v.model}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            {/* Floating Brand Badges */}
                            <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
                              {v.ownershipType === "PLATFORM" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/85 backdrop-blur-md text-secondary-fixed text-[11px] font-bold tracking-wide shadow-sm">
                                  <span className="material-symbols-outlined text-[13px] text-secondary">
                                    verified
                                  </span>
                                  Xe công ty
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-lowest/90 backdrop-blur-md text-primary text-[11px] font-bold tracking-wide shadow-sm">
                                  <span className="material-symbols-outlined text-[13px] text-secondary">
                                    handshake
                                  </span>
                                  Xe đối tác
                                </span>
                              )}
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-md text-on-surface text-[10px] font-semibold shadow-sm">
                                {v.supportedModes === "BOTH"
                                  ? "Tự lái / Có tài xế"
                                  : v.supportedModes === "WITH_DRIVER"
                                    ? "Có tài xế"
                                    : "Tự lái"}
                              </span>
                            </div>
                            {/* Wishlist Heart */}
                            <button
                              type="button"
                              onClick={() => setFavorites((prev) => ({ ...prev, [v.id]: !prev[v.id] }))}
                              aria-label="Lưu xe yêu thích"
                              className={`absolute top-3 right-3 w-8 h-8 rounded-full bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                                isFav ? "text-error" : "text-on-surface hover:text-error"
                              }`}
                            >
                              <span
                                className={`material-symbols-outlined text-[18px] ${isFav ? "ms-fill" : ""}`}
                              >
                                favorite
                              </span>
                            </button>
                            {/* Rating Chip */}
                            <div className="absolute bottom-3 right-3 px-2 py-1 rounded-lg bg-surface-container-lowest/90 backdrop-blur-md flex items-center gap-1 shadow-sm">
                              <span className="material-symbols-outlined ms-fill text-secondary text-[14px]">
                                star
                              </span>
                              <span className="font-label-sm text-label-sm text-on-surface font-bold">
                                {v._count?.ratings ? Number(v.ratingAvg).toFixed(1) : "Chưa có đánh giá"}
                              </span>
                              <span className="text-[10px] text-on-surface-variant">
                                ({v.totalRentals ?? 0})
                              </span>
                            </div>
                          </div>

                          {/* Vehicle Content */}
                          <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
                            <div>
                              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider block">
                                {v.vehicleType.name}
                              </span>
                              <h3 className="font-title-lg text-title-lg text-on-surface font-bold group-hover:text-secondary transition-colors line-clamp-1">
                                {v.brand} {v.model} {v.year}
                              </h3>
                            </div>

                            {/* Specification Micro-Grid */}
                            <div className="grid grid-cols-3 gap-2 py-2 bg-surface-container-low rounded-lg p-2.5">
                              <div className="flex items-center gap-1.5 text-on-surface-variant">
                                <span className="material-symbols-outlined text-[16px] text-secondary">
                                  airline_seat_recline_normal
                                </span>
                                <span className="font-body-sm text-body-sm truncate">{v.seats} Chỗ</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-on-surface-variant">
                                <span className="material-symbols-outlined text-[16px] text-secondary">
                                  auto_transmission
                                </span>
                                <span className="font-body-sm text-body-sm truncate">
                                  {v.transmission === "MANUAL" ? "Số sàn" : "Tự động"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-on-surface-variant">
                                <span className="material-symbols-outlined text-[16px] text-secondary">
                                  {v.fuelType === "ELECTRIC" ? "electric_bolt" : "local_gas_station"}
                                </span>
                                <span className="font-body-sm text-body-sm truncate">
                                  {v.fuelType === "ELECTRIC"
                                    ? "Điện"
                                    : v.fuelType === "DIESEL"
                                      ? "Dầu"
                                      : "Xăng"}
                                </span>
                              </div>
                            </div>

                            {/* Pricing & CTA Anchor */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                              <div className="min-w-0">
                                <span className="block text-[11px] text-on-surface-variant">Giá ưu đãi</span>
                                <div className="flex items-baseline gap-1 whitespace-nowrap">
                                  <span className="font-title-lg text-[15.5px] leading-tight text-on-surface font-bold">
                                    {money(v.dailyRate)}
                                  </span>
                                  <span className="text-[11.5px] text-on-surface-variant">/ngày</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openDetail(v.id)}
                                className="px-3 py-2 rounded-xl bg-primary text-on-primary hover:bg-inverse-surface text-[12.5px] font-semibold whitespace-nowrap shrink-0 ml-auto shadow-sm transition-all cursor-pointer"
                              >
                                Xem chi tiết
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {/* Trust & Technical Support Guarantee Banner */}
                  <div className="bg-surface-container-low rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-primary text-secondary-fixed flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[24px]">verified_user</span>
                      </div>
                      <div>
                        <h4 className="font-title-lg text-title-lg text-on-surface font-bold">
                          Bảo hiểm 2 chiều MIC &amp; Hỗ trợ cứu hộ 24/7 toàn quốc
                        </h4>
                        <p className="font-body-md text-body-md text-on-surface-variant">
                          100% dòng xe được kiểm định 45 hạng mục kỹ thuật an toàn trước khi bàn giao. Miễn
                          phí đổi xe tương đương nếu phát sinh sự cố.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-label-sm text-label-sm text-secondary font-bold bg-surface-container-lowest px-3 py-1.5 rounded-full shadow-sm">
                        An tâm hành trình
                      </span>
                    </div>
                  </div>

                  {/* Accessible Luxury Pagination Component */}
                  {filteredCatalog.length > 0 && (
                    <nav
                      aria-label="Phân trang xe"
                      className="flex flex-wrap items-center justify-center gap-2 pt-4 pb-8"
                    >
                      <button
                        type="button"
                        disabled={catalogPage <= 1}
                        onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                        className="w-10 h-10 rounded-xl bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center shadow-sm transition-all disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                      </button>
                      {(() => {
                        const maxVisible = 7;
                        const half = Math.floor(maxVisible / 2);
                        let startPage = Math.max(1, catalogPage - half);
                        const endPage = Math.min(totalCatalogPages, startPage + maxVisible - 1);
                        if (endPage - startPage + 1 < maxVisible) {
                          startPage = Math.max(1, endPage - maxVisible + 1);
                        }
                        return Array.from({ length: endPage - startPage + 1 }, (_, idx) => {
                          const pageNum = startPage + idx;
                          return (
                            <button
                              key={pageNum}
                              type="button"
                              onClick={() => setCatalogPage(pageNum)}
                              className={`w-10 h-10 rounded-xl font-label-md text-label-md shadow-sm transition-all cursor-pointer ${
                                catalogPage === pageNum
                                  ? "bg-primary text-on-primary"
                                  : "bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        });
                      })()}
                      <button
                        type="button"
                        disabled={catalogPage >= totalCatalogPages}
                        onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                        className="w-10 h-10 rounded-xl bg-surface-container-lowest text-on-surface hover:bg-surface-container flex items-center justify-center shadow-sm transition-all disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                      </button>
                    </nav>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: VEHICLE DETAIL & CHECKOUT */}
        {tab === "detail" && (
          <CustomerVehicleDetailView
            detail={detailRes.data}
            loading={detailRes.loading}
            error={detailRes.error}
            rentalMode={rentalMode}
            onChangeRentalMode={setRentalMode}
            preferredDriverId={preferredDriverId}
            onChangePreferredDriverId={setPreferredDriverId}
            pickupMethod={pickupMethod}
            onChangePickupMethod={setPickupMethod}
            startAt={startAt}
            endAt={endAt}
            onChangeStartAt={setStartAt}
            onChangeEndAt={setEndAt}
            deliveryPoint={deliveryPoint}
            onChangeDeliveryPoint={setDeliveryPoint}
            promotionCode={promotionCode}
            onChangePromotionCode={setPromotionCode}
            includeInsurance={includeInsurance}
            onChangeIncludeInsurance={setIncludeInsurance}
            paymentMethod={paymentMethod}
            onChangePaymentMethod={setPaymentMethod}
            quote={quote}
            quoteBusy={quoteBusy}
            onCalculateQuote={() => void calculateQuote()}
            onBook={submitVehicleBooking}
            bookBusy={busy}
            onBack={() => setTab("search")}
            onOpenKyc={() => requireAuthTab("kyc")}
          />
        )}

        {/* TAB 4: PRIVATE DRIVER */}
        {tab === "private-driver" && (
          <PrivateDriverView
            initialPickup={privatePickupPreset}
            onGoHome={() => setTab("home")}
            onBooked={(created) => {
              if (!isAuthenticated) {
                navigate("/login");
                return;
              }
              setNotice(`Đã đặt dịch vụ tài xế riêng #${created.bookingCode}!`);
              setSelectedRentalId(created.id);
              setTab("rentals");
              void rentalsRes.reload();
            }}
          />
        )}

        {/* TAB 5: RENTALS & VIETQR */}
        {tab === "rentals" && (
          <>
            <Feedback error={activeRental.error || rentalsRes.error} />
            <CustomerRentalsTab
              key={selectedRentalId}
              rentals={rentals}
              activeDetail={activeRental.data?.id === selectedRentalId ? activeRental.data : null}
              selectedId={selectedRentalId}
              onSelect={setSelectedRentalId}
              onAction={handleRentalAction}
              onRefresh={async () => {
                await Promise.all([rentalsRes.reload(), activeRental.reload()]);
              }}
              busy={busy}
            />
          </>
        )}

        {/* TAB 6: KYC & ESCROW WALLET */}
        {tab === "kyc" && (
          <>
            <Feedback error={docsRes.error || walletRes.error} />
            <CustomerKycTab
              docs={docsRes.data ?? []}
              wallet={walletRes.data}
              onSubmit={handleKycSubmit}
              onReloadWallet={async () => {
                await walletRes.reload();
              }}
              busy={busy}
            />
          </>
        )}
        {tab === "rentals" && (
          <RentalHistory
            scope="customer"
            onSelect={(id) => {
              setSelectedRentalId(id);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {tab === "kyc" && <WalletHistory scope="customer" />}
      </main>

      <SiteFooter
        variant={tab === "home" || tab === "private-driver" ? "dark" : "light"}
        onNavigateTab={(next) => {
          requireAuthTab(next);
        }}
      />
    </div>
  );
}
