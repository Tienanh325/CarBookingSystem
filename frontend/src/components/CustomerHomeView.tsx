import { useState } from "react";
import {
  BadgeCheck,
  Building2,
  CalendarCheck,
  Car,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  FileCheck,
  Fuel,
  Gauge,
  HandCoins,
  Headphones,
  HelpCircle,
  KeyRound,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Users,
  Zap
} from "lucide-react";
import { Link } from "react-router-dom";
import { VehicleThumbnail } from "./VehicleVisual";
import { labels, money, type Vehicle, type VehicleType } from "../types";

export interface CustomerHomeViewProps {
  vehicles: Vehicle[];
  vehicleTypes: VehicleType[];
  onNavigateToBook: (params?: {
    category?: "" | "CAR" | "MOTORBIKE";
    locationKeyword?: string;
    rentalMode?: "SELF_DRIVE" | "WITH_DRIVER";
    vehicleTypeId?: string;
  }) => void;
  onInspectVehicle: (vehicle: Vehicle) => void;
  onSelectVehicle: (vehicleId: string) => void;
}

export function CustomerHomeView({
  vehicles,
  vehicleTypes: _vehicleTypes,
  onNavigateToBook,
  onInspectVehicle,
  onSelectVehicle
}: CustomerHomeViewProps) {
  const [heroMode, setHeroMode] = useState<"SELF_DRIVE" | "WITH_DRIVER">("SELF_DRIVE");
  const [heroLocation, setHeroLocation] = useState("");
  const [heroCategory, setHeroCategory] = useState<"" | "CAR" | "MOTORBIKE">("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeSegmentTab, setActiveSegmentTab] = useState<string>("ALL");

  const popularLocations = [
    {
      name: "Sân bay Tân Sơn Nhất",
      sub: "Giao nhận xe tận sảnh Ga Quốc nội & Quốc tế",
      filter: "Sân bay Tân Sơn Nhất",
      badge: "Phổ biến nhất"
    },
    {
      name: "Quận 1 — Bến Thành",
      sub: "Bãi xe trung tâm TP.HCM — 72 Lê Thánh Tôn",
      filter: "Quận 1",
      badge: "Trung tâm"
    },
    {
      name: "Quận 7 — Phú Mỹ Hưng",
      sub: "Khu đô thị văn minh, đa dạng xe gia đình & xe sang",
      filter: "Quận 7",
      badge: "Xe cao cấp"
    },
    {
      name: "TP. Thủ Đức — Thảo Điền",
      sub: "Bãi xe hiện đại, nhận xe nhanh trong 15 phút",
      filter: "Thủ Đức",
      badge: "Giao nhanh"
    },
    {
      name: "Quận 3 — Võ Thị Sáu",
      sub: "Trạm xe máy & xe điện thông minh, giá tiết kiệm",
      filter: "Quận 3",
      badge: "Xe máy & Điện"
    }
  ];

  const categories = [
    {
      id: "ALL",
      name: "Tất cả các dòng xe",
      icon: Car,
      desc: "Toàn bộ 18+ mẫu xe máy, sedan, SUV và xe điện",
      category: "" as const
    },
    {
      id: "SEDAN",
      name: "Xe 4-5 chỗ Sedan",
      icon: Car,
      desc: "Toyota Vios, Honda City, Mazda 3 — Tiết kiệm, êm ái",
      category: "CAR" as const
    },
    {
      id: "SUV",
      name: "Xe 7 chỗ SUV / MPV",
      icon: Users,
      desc: "Innova Cross, Xpander, Santa Fe, Carnival — Gia đình & du lịch",
      category: "CAR" as const
    },
    {
      id: "EV",
      name: "Xe điện VinFast",
      icon: Zap,
      desc: "VF 5 Plus, VF 8, VF 9 — Xanh, thông minh, êm ái",
      category: "CAR" as const
    },
    {
      id: "MOTORBIKE",
      name: "Xe máy & Côn tay",
      icon: Compass,
      desc: "Honda SH 160i, CB500X, NVX, Feliz S — Linh hoạt phố thị",
      category: "MOTORBIKE" as const
    }
  ];

  const filteredFeaturedVehicles = vehicles.filter((v) => {
    if (activeSegmentTab === "ALL") return true;
    if (activeSegmentTab === "SEDAN")
      return v.vehicleType.category === "CAR" && v.seats <= 5 && v.fuelType !== "ELECTRIC";
    if (activeSegmentTab === "SUV") return v.vehicleType.category === "CAR" && v.seats >= 7;
    if (activeSegmentTab === "EV") return v.fuelType === "ELECTRIC";
    if (activeSegmentTab === "MOTORBIKE") return v.vehicleType.category === "MOTORBIKE";
    return true;
  });

  const displayVehicles = filteredFeaturedVehicles.slice(0, 6);

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    onNavigateToBook({
      rentalMode: heroMode,
      locationKeyword: heroLocation,
      category: heroCategory
    });
  }

  const steps = [
    {
      num: "01",
      title: "Tìm kiếm & Lựa chọn xe",
      icon: Search,
      desc: "Chọn địa điểm nhận xe, khoảng thời gian và dòng xe ưng ý với bộ lọc giá minh bạch, chuẩn xác."
    },
    {
      num: "02",
      title: "Đặt xe & Đặt cọc giữ chỗ",
      icon: CalendarCheck,
      desc: "Kiểm tra báo giá chi tiết gồm tiền thuê, bảo hiểm và VAT. Đặt cọc 30% giữ chỗ nhanh chóng qua Ví GoRent hoặc VietQR."
    },
    {
      num: "03",
      title: "Nhận xe & Biên bản số",
      icon: KeyRound,
      desc: "Gặp chủ xe hoặc nhận xe tại trạm GoRent (hoặc giao tận nơi). Kiểm tra ngoại quan xe và ký biên bản số điện tử."
    },
    {
      num: "04",
      title: "Trả xe & Hoàn trả cọc",
      icon: RotateCcw,
      desc: "Bàn giao xe đúng giờ hẹn. Tiền cọc thế chấp được hoàn trả 100% tự động về ví ngay sau khi nghiệm thu."
    }
  ];

  const requirements = [
    {
      icon: FileCheck,
      title: "1. Giấy tờ tùy thân",
      badge: "Bắt buộc",
      items: [
        "CCCD gắn chip còn thời hạn (hoặc Hộ chiếu hợp lệ).",
        "Chụp ảnh mặt trước, mặt sau và ảnh chân dung xác thực trên cổng KYC của GoRent.",
        "Thông tin đối soát bảo mật theo tiêu chuẩn an toàn dữ liệu."
      ]
    },
    {
      icon: BadgeCheck,
      title: "2. Giấy phép lái xe (GPLX)",
      badge: "Hợp lệ",
      items: [
        "GPLX hạng B1, B2 trở lên đối với ô tô 4-7 chỗ và bán tải.",
        "GPLX hạng A1 hoặc A2 đối với xe máy, xe điện và mô tô côn tay.",
        "Thời hạn giấy phép lái xe phải dài hơn thời gian kết thúc chuyến thuê."
      ]
    },
    {
      icon: HandCoins,
      title: "3. Tài sản thế chấp (Cọc xe)",
      badge: "Minh bạch",
      items: [
        "Xe máy: Cọc thế chấp từ 1.000.000đ – 3.500.000đ tùy dòng xe.",
        "Ô tô: Cọc thế chấp từ 2.500.000đ – 8.000.000đ (hoặc xe máy chính chủ tương đương).",
        "Được hoàn trả 100% về ví sau khi kiểm tra biên bản trả xe không có phát sinh."
      ]
    }
  ];

  const advantages = [
    {
      icon: Car,
      title: "Hợp nhất 3-trong-1 tiện lợi",
      desc: "Kết nối đội xe GoRent B2C duyệt ngay, xe đối tác P2P đa dạng mẫu mã và tài xế chuyên nghiệp khi bạn cần nghỉ ngơi."
    },
    {
      icon: ShieldCheck,
      title: "Minh bạch cọc thế chấp & VAT",
      desc: "Báo giá rõ ràng từng cấu phần, tiền cọc được giữ an toàn và xuất hóa đơn VAT điện tử đúng quy định pháp luật."
    },
    {
      icon: Truck,
      title: "Giao nhận xe tận nơi theo tọa độ",
      desc: "Hỗ trợ mang xe đến tận nhà riêng, cơ quan, khách sạn hoặc bến xe/sân bay Tân Sơn Nhất theo yêu cầu của bạn."
    },
    {
      icon: Headphones,
      title: "Bảo hiểm & Cứu hộ SOS 24/7",
      desc: "Mọi chuyến đi đều được hỗ trợ gói bảo hiểm thân vỏ & tai nạn cùng đường dây nóng cứu hộ khẩn cấp 1900 6868."
    }
  ];

  const testimonials = [
    {
      name: "Trần Hữu Nghĩa",
      role: "Doanh nhân · Thuê VinFast VF 8 Plus",
      rating: 5,
      avatar: "TH",
      content:
        "Tôi thường xuyên thuê xe đi công tác tại các tỉnh lân cận. Quy trình thuê xe GoRent cực kỳ nhanh, eKYC chỉ mất chưa đầy 3 phút. Xe điện lái rất đầm chắc, trả xe xong tiền cọc về ví ngay lập tức."
    },
    {
      name: "Lê Phương Thảo",
      role: "Khách hàng gia đình · Thuê Toyota Innova Cross",
      rating: 5,
      avatar: "PT",
      content:
        "Cả nhà 6 người đi du lịch Vũng Tàu cuối tuần. Xe Innova Cross Hybrid rất rộng và êm, tiết kiệm xăng. Báo giá rất minh bạch, đã bao gồm bảo hiểm và VAT nên rất yên tâm, không lo phụ phí ẩn."
    },
    {
      name: "Hoàng Minh Tuấn",
      role: "Phượt thủ · Thuê Honda CB500X Touring",
      rating: 5,
      avatar: "MT",
      content:
        "Dòng xe côn tay phân khối lớn được bảo dưỡng rất kỹ càng, phanh ABS và lốp xe hoạt động hoàn hảo trên suốt cung đường đèo. Rất hài lòng với sự tận tâm của đội ngũ GoRent."
    }
  ];

  const faqs = [
    {
      q: "Thủ tục thuê xe tự lái trên GoRent gồm những gì?",
      a: "Bạn chỉ cần có CCCD gắn chip (hoặc Hộ chiếu), Giấy phép lái xe phù hợp với loại xe thuê (hạng A1/A2 cho xe máy, B1/B2 cho ô tô) và khoản tiền cọc thế chấp (hoặc xe máy chính chủ tương đương). Toàn bộ thủ tục duyệt KYC được thực hiện trực tuyến nhanh chóng."
    },
    {
      q: "Tiền cọc thế chấp và tiền cọc giữ chỗ khác nhau như thế nào?",
      a: "Cọc giữ chỗ (30% tiền thuê) dùng để xác nhận khóa lịch xe với hệ thống hoặc chủ xe đối tác. Cọc thế chấp là khoản ký quỹ đảm bảo tài sản xe trong suốt thời gian bạn sử dụng và sẽ được hoàn trả 100% ngay sau khi ký biên bản trả xe."
    },
    {
      q: "Thuê xe có tài xế có cần đặt cọc thế chấp không?",
      a: "Hoàn toàn KHÔNG! Khi bạn chọn chế độ 'Có tài xế', bạn được MIỄN 100% tiền cọc thế chấp xe. Tài xế của GoRent sẽ chịu trách nhiệm bảo quản xe và lái xe phục vụ bạn suốt hành trình."
    },
    {
      q: "Phụ phí vượt số km và quá giờ được tính như thế nào?",
      a: "Mỗi xe có định mức km/ngày (thường 250km - 350km/ngày). Nếu vượt quá, phụ phí dao động từ 3.000đ - 5.000đ/km tùy dòng xe. Phụ phí quá giờ từ 50.000đ - 190.000đ/giờ. Tất cả đều được niêm yết công khai trong mục 'Biểu phí & Phụ trội' của từng xe."
    },
    {
      q: "Tôi có thể nhận xe tại sân bay Tân Sơn Nhất không?",
      a: "Có! GoRent có sẵn đội xe tại khu vực Sân bay Tân Sơn Nhất và hỗ trợ giao xe trực tiếp tại sảnh Ga Quốc nội / Ga Quốc tế hoặc bàn giao tại bãi xe Tân Bình cách sân bay chỉ 5 phút di chuyển."
    }
  ];

  return (
    <div className="sigo-home-container">
      {/* 1. HERO SECTION */}
      <section className="sigo-hero-card">
        <div className="sigo-hero-content">
          <div className="sigo-hero-badge">
            <Sparkles size={16} /> Nền tảng thuê xe tự lái & có tài xế hàng đầu
          </div>
          <h1 className="sigo-hero-title">Thuê xe tự lái & có tài xế — Nhanh chóng, Tiện lợi & Tiết kiệm</h1>
          <p className="sigo-hero-subtitle">
            Hơn 18+ dòng xe đời mới tại TP.HCM & toàn quốc. Minh bạch cọc thế chấp, bảo hiểm vật chất 2 chiều
            và hoàn trả cọc 100% tự động qua ví.
          </p>

          {/* Quick Search Widget */}
          <form className="sigo-search-widget" onSubmit={handleHeroSearch}>
            <div className="sigo-search-modes">
              <button
                type="button"
                className={`sigo-mode-btn ${heroMode === "SELF_DRIVE" ? "active" : ""}`}
                onClick={() => setHeroMode("SELF_DRIVE")}
              >
                <KeyRound size={15} /> Tự lái (cần KYC + Cọc)
              </button>
              <button
                type="button"
                className={`sigo-mode-btn ${heroMode === "WITH_DRIVER" ? "active" : ""}`}
                onClick={() => setHeroMode("WITH_DRIVER")}
              >
                <Users size={15} /> Có tài xế (Miễn cọc xe)
              </button>
            </div>

            <div className="sigo-search-inputs">
              <div className="sigo-search-field">
                <label htmlFor="sigo-loc-select">
                  <MapPin size={15} className="sigo-field-icon" /> Điểm nhận xe
                </label>
                <select
                  id="sigo-loc-select"
                  value={heroLocation}
                  onChange={(e) => setHeroLocation(e.target.value)}
                >
                  <option value="">Tất cả địa điểm tại TP.HCM</option>
                  <option value="Sân bay Tân Sơn Nhất">Sân bay Tân Sơn Nhất (Tân Bình)</option>
                  <option value="Quận 1">Quận 1 — Bến Thành / Lê Thánh Tôn</option>
                  <option value="Quận 7">Quận 7 — Phú Mỹ Hưng</option>
                  <option value="Thủ Đức">TP. Thủ Đức — Thảo Điền</option>
                  <option value="Quận 3">Quận 3 — Võ Thị Sáu</option>
                  <option value="Bình Thạnh">Bình Thạnh — Bạch Đằng</option>
                  <option value="Phú Nhuận">Phú Nhuận — Phan Xích Long</option>
                </select>
              </div>

              <div className="sigo-search-field">
                <label htmlFor="sigo-cat-select">
                  <Car size={15} className="sigo-field-icon" /> Nhóm phương tiện
                </label>
                <select
                  id="sigo-cat-select"
                  value={heroCategory}
                  onChange={(e) => setHeroCategory(e.target.value as "" | "CAR" | "MOTORBIKE")}
                >
                  <option value="">Tất cả (Ô tô & Xe máy)</option>
                  <option value="CAR">Ô tô 4-7 chỗ & Bán tải</option>
                  <option value="MOTORBIKE">Xe máy & Côn tay</option>
                </select>
              </div>

              <div className="sigo-search-action">
                <button type="submit" className="sigo-search-submit-btn">
                  <Search size={16} /> Tìm xe ngay
                </button>
              </div>
            </div>
          </form>

          {/* 4 Trust Badges */}
          <div className="sigo-trust-badges">
            <div className="sigo-trust-item">
              <Zap size={18} className="trust-icon" />
              <div>
                <strong>Duyệt eKYC 5 phút</strong>
                <span>Xác thực CCCD nhanh chóng</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <ShieldCheck size={18} className="trust-icon" />
              <div>
                <strong>Bảo hiểm 2 chiều</strong>
                <span>Cứu hộ khẩn cấp 24/7</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <HandCoins size={18} className="trust-icon" />
              <div>
                <strong>Hoàn 100% cọc</strong>
                <span>Tự động về ví sau khi trả xe</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <Truck size={18} className="trust-icon" />
              <div>
                <strong>Giao xe tận nơi</strong>
                <span>Theo tọa độ khách yêu cầu</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CATEGORY SEGMENT TABS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Khám phá dòng xe</span>
            <h2>Phân khúc xe được thuê nhiều nhất</h2>
            <p className="muted-copy">
              Lựa chọn chiếc xe lý tưởng phù hợp cho chuyến đi, công tác hay kỳ nghỉ gia đình của bạn.
            </p>
          </div>
          <button type="button" className="secondary-button" onClick={() => onNavigateToBook()}>
            Xem tất cả {vehicles.length} xe <ChevronRight size={15} />
          </button>
        </div>

        <div className="sigo-category-tabs">
          {categories.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.id}
                type="button"
                className={`sigo-category-tab ${activeSegmentTab === c.id ? "active" : ""}`}
                onClick={() => setActiveSegmentTab(c.id)}
              >
                <Icon size={18} />
                <div style={{ textAlign: "left" }}>
                  <strong>{c.name}</strong>
                  <span className="cat-desc">{c.desc}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Featured Vehicles Grid */}
        <div className="sigo-vehicles-grid">
          {displayVehicles.map((vehicle) => {
            const isPlatform = vehicle.ownershipType === "PLATFORM";
            return (
              <article key={vehicle.id} className="sigo-vehicle-card">
                <div className="sigo-vehicle-thumb-box">
                  <VehicleThumbnail vehicle={vehicle} />
                  <span className={`sigo-source-tag ${isPlatform ? "platform" : "partner"}`}>
                    {isPlatform ? "Đội xe GoRent" : "Đối tác P2P"}
                  </span>
                  <span className="sigo-rating-tag">
                    <Star size={12} fill="#ffb400" color="#ffb400" /> 5.0 (24)
                  </span>
                </div>

                <div className="sigo-vehicle-body">
                  <div className="sigo-vehicle-header">
                    <div>
                      <h3 className="sigo-vehicle-name">
                        {vehicle.brand} {vehicle.model}
                      </h3>
                      <p className="sigo-vehicle-year">
                        Đời {vehicle.year} · Biển số <span className="spec-chip">{vehicle.plateNumber}</span>
                      </p>
                    </div>
                  </div>

                  <div className="sigo-vehicle-specs">
                    <span>
                      <Users size={13} /> {vehicle.seats} chỗ
                    </span>
                    <span>
                      <Gauge size={13} /> {labels[vehicle.transmission] ?? vehicle.transmission}
                    </span>
                    <span>
                      <Fuel size={13} /> {labels[vehicle.fuelType] ?? vehicle.fuelType}
                    </span>
                    <span>
                      <Clock size={13} /> {vehicle.dailyKmLimit ?? 300} km/ngày
                    </span>
                  </div>

                  <p className="sigo-vehicle-loc">
                    <MapPin size={13} /> {vehicle.pickupAddress ?? "Bãi xe trung tâm TP.HCM"}
                  </p>

                  <div className="sigo-vehicle-footer">
                    <div>
                      <div className="sigo-daily-price">
                        {money(vehicle.dailyRate)}
                        <span className="unit">/ngày</span>
                      </div>
                      <div className="sigo-deposit-note">
                        Cọc: {money(vehicle.securityDepositAmount)} · {money(vehicle.hourlyRate)}/giờ
                      </div>
                    </div>

                    <div className="sigo-card-actions">
                      <button
                        type="button"
                        className="secondary-button compact-btn"
                        onClick={() => onInspectVehicle(vehicle)}
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        className="primary-button compact-btn"
                        onClick={() => {
                          onSelectVehicle(vehicle.id);
                          onNavigateToBook();
                        }}
                      >
                        Thuê xe
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. POPULAR PICKUP HUBS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Bãi xe & Trạm trung chuyển</span>
            <h2>Địa điểm nhận xe phổ biến</h2>
            <p className="muted-copy">
              Nhận xe nhanh chóng tại sân bay, trung tâm tài chính hoặc yêu cầu giao xe tận nơi theo tọa độ.
            </p>
          </div>
        </div>

        <div className="sigo-locations-grid">
          {popularLocations.map((loc) => (
            <div
              key={loc.name}
              className="sigo-location-card"
              onClick={() => onNavigateToBook({ locationKeyword: loc.filter })}
              role="button"
              tabIndex={0}
            >
              <div className="loc-card-header">
                <MapPin size={20} className="loc-icon" />
                <span className="loc-badge">{loc.badge}</span>
              </div>
              <h3 className="loc-title">{loc.name}</h3>
              <p className="loc-sub">{loc.sub}</p>
              <div className="loc-action">
                <span>Xem xe tại đây</span>
                <ChevronRight size={15} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. 4-STEP RENTAL PROCESS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Quy trình đơn giản</span>
            <h2>Thuê xe dễ dàng chỉ với 4 bước</h2>
            <p className="muted-copy">
              Trải nghiệm đặt xe trực tuyến minh bạch, bảo mật và nhanh chóng như nền tảng Sigo hiện đại.
            </p>
          </div>
        </div>

        <div className="guide-steps-grid">
          {steps.map((st) => {
            const Icon = st.icon;
            return (
              <div key={st.num} className="guide-step-card">
                <div className="guide-step-top">
                  <span className="guide-step-num">{st.num}</span>
                  <div className="guide-step-icon">
                    <Icon size={20} />
                  </div>
                </div>
                <h3 className="guide-step-title">{st.title}</h3>
                <p className="guide-step-desc">{st.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. REQUIREMENTS & DOCUMENTS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Thủ tục & Điều kiện</span>
            <h2>Giấy tờ cần chuẩn bị khi thuê xe tự lái</h2>
            <p className="muted-copy">
              Tiết kiệm thời gian tối đa, chỉ cần các thao tác một lần duy nhất trên hệ thống GoRent.
            </p>
          </div>
        </div>

        <div className="guide-req-grid">
          {requirements.map((req) => {
            const Icon = req.icon;
            return (
              <div key={req.title} className="guide-req-card">
                <div className="guide-req-header">
                  <div className="guide-req-icon-wrap">
                    <Icon size={18} />
                  </div>
                  <div>
                    <h3 className="guide-req-title">{req.title}</h3>
                    <span className="guide-req-badge">{req.badge}</span>
                  </div>
                </div>
                <ul className="guide-req-list">
                  {req.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. COMPETITIVE ADVANTAGES */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Lợi thế cạnh tranh</span>
            <h2>Tại sao hơn 15.000+ khách hàng tin chọn GoRent?</h2>
            <p className="muted-copy">
              Kết nối trọn vẹn mọi nhu cầu di chuyển trên một nền tảng công nghệ số hóa toàn diện.
            </p>
          </div>
        </div>

        <div className="guide-advantages-grid">
          {advantages.map((adv) => {
            const Icon = adv.icon;
            return (
              <div key={adv.title} className="guide-advantage-card">
                <div className="guide-advantage-icon">
                  <Icon size={22} />
                </div>
                <div>
                  <h3 className="guide-advantage-title">{adv.title}</h3>
                  <p className="guide-advantage-desc">{adv.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. CUSTOMER TESTIMONIALS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Khách hàng nói gì về chúng tôi</span>
            <h2>Đánh giá từ người thuê thực tế</h2>
            <p className="muted-copy">
              Điểm trung bình 4.9/5.0 từ hơn 15.200 chuyến đi an toàn trên khắp mọi miền tổ quốc.
            </p>
          </div>
        </div>

        <div className="sigo-testimonials-grid">
          {testimonials.map((item) => (
            <div key={item.name} className="sigo-testimonial-card">
              <div className="testi-stars">
                {Array.from({ length: item.rating }).map((_, i) => (
                  <Star key={i} size={15} fill="#ffb400" color="#ffb400" />
                ))}
              </div>
              <p className="testi-content">"{item.content}"</p>
              <div className="testi-author">
                <div className="testi-avatar">{item.avatar}</div>
                <div>
                  <strong className="testi-name">{item.name}</strong>
                  <span className="testi-role">{item.role}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8. PARTNER BANNERS */}
      <section className="guide-partner-banner">
        <div className="guide-partner-content">
          <div className="guide-partner-badge">Hợp tác đối tác P2P & Tài xế</div>
          <h2>Bạn đang có xe nhàn rỗi hoặc muốn trở thành tài xế chuyên nghiệp?</h2>
          <p>
            Đăng ký trở thành Đối tác chủ xe GoRent để gia tăng thu nhập thụ động từ{" "}
            <strong>15 - 35 triệu đồng/tháng</strong>, hoặc gia nhập đội ngũ tài xế với chế độ đãi ngộ hấp dẫn
            và 100% không cần đặt cọc xe.
          </p>
          <div
            className="guide-partner-actions"
            style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 14 }}
          >
            <Link to="/owner" className="guide-partner-btn">
              <Building2 size={16} /> Đăng ký cho thuê xe ngay
            </Link>
            <Link
              to="/driver"
              className="guide-partner-btn secondary"
              style={{
                background: "rgba(255,255,255,0.15)",
                color: "#fff",
                borderColor: "rgba(255,255,255,0.3)"
              }}
            >
              <Users size={16} /> Gia nhập đội ngũ tài xế
            </Link>
          </div>
        </div>
      </section>

      {/* 9. FAQ ACCORDION */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Hỏi đáp</span>
            <h2>Câu hỏi thường gặp (FAQ)</h2>
            <p className="muted-copy">
              Giải đáp nhanh những thắc mắc phổ biến nhất khi đặt thuê xe trên hệ thống.
            </p>
          </div>
        </div>

        <div className="guide-faq-list">
          {faqs.map((faq, index) => {
            const isOpen = openFaq === index;
            return (
              <div key={index} className={`guide-faq-item ${isOpen ? "open" : ""}`}>
                <button
                  type="button"
                  className="guide-faq-trigger"
                  onClick={() => setOpenFaq(isOpen ? null : index)}
                  aria-expanded={isOpen}
                >
                  <span className="guide-faq-q">
                    <HelpCircle size={17} className="guide-faq-icon" />
                    {faq.q}
                  </span>
                  <ChevronDown size={18} className="guide-faq-chevron" />
                </button>
                {isOpen && (
                  <div className="guide-faq-answer">
                    <p>{faq.a}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
