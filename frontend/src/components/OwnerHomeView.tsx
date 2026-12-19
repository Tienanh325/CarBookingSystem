import { useState } from "react";
import {
  BadgeCheck,
  Building2,
  CalendarCheck,
  Car,
  ChevronDown,
  Coins,
  FileCheck,
  HelpCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Zap
} from "lucide-react";

export interface OwnerHomeViewProps {
  onGoToVehicles: () => void;
  onGoToRentals: () => void;
  vehicleCount: number;
  rentalCount: number;
}

export function OwnerHomeView({
  onGoToVehicles,
  onGoToRentals,
  vehicleCount,
  rentalCount
}: OwnerHomeViewProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const pillars = [
    {
      icon: ShieldCheck,
      title: "Bảo hiểm vật chất 2 chiều",
      desc: "An tâm tuyệt đối khi bàn giao xe cho khách. Mọi chuyến đi đều có bảo hiểm vật chất hỗ trợ thẩm định và xử lý bồi thường khi có va quẹt."
    },
    {
      icon: BadgeCheck,
      title: "Khách thuê định danh điện tử (eKYC) 100%",
      desc: "Khách hàng bắt buộc xác thực CCCD gắn chip, giấy phép lái xe hợp lệ và không có lịch sử xấu trước khi được nhận chìa khóa xe."
    },
    {
      icon: Wallet,
      title: "Quyết toán định kỳ T+N minh bạch",
      desc: "Tiền thuê tự động chuyển vào Ví GoRent ngay sau khi hoàn thành chuyến. Bóc tách rõ phí sàn, hóa đơn thuế và rút về ngân hàng 24/7."
    },
    {
      icon: CalendarCheck,
      title: "Chủ động 100% lịch sử dụng",
      desc: "Dễ dàng khóa lịch xe khi gia đình có việc cần dùng. Tự do thiết lập đơn giá ngày, giờ và quy định mức phụ phí quá giờ/vượt km."
    }
  ];

  const earnings = [
    {
      type: "Xe 4-5 chỗ Sedan",
      models: "Toyota Vios, Honda City, Mazda 3",
      range: "12.000.000 – 18.000.000 đ",
      avgDays: "15 - 20 ngày/tháng",
      dailyRate: "650.000 – 850.000 đ/ngày",
      icon: Car
    },
    {
      type: "Xe 7 chỗ SUV / MPV",
      models: "Innova Cross, Xpander, Santa Fe",
      range: "20.000.000 – 32.000.000 đ",
      avgDays: "18 - 22 ngày/tháng",
      dailyRate: "950.000 – 1.600.000 đ/ngày",
      icon: Users
    },
    {
      type: "Xe điện VinFast",
      models: "VinFast VF 5 Plus, VF 8, VF 9",
      range: "18.000.000 – 30.000.000 đ",
      avgDays: "18 - 24 ngày/tháng",
      dailyRate: "650.000 – 2.200.000 đ/ngày",
      icon: Zap
    },
    {
      type: "Xe bán tải Pickup",
      models: "Ford Ranger Wildtrak, Hilux",
      range: "16.000.000 – 25.000.000 đ",
      avgDays: "14 - 18 ngày/tháng",
      dailyRate: "1.000.000 – 1.400.000 đ/ngày",
      icon: TrendingUp
    }
  ];

  const steps = [
    {
      num: "01",
      title: "Đăng ký thông tin & Đặt giá",
      desc: "Nhập biển số xe, thông số kỹ thuật, hình ảnh thực tế và đơn giá cho thuê theo ngày/giờ."
    },
    {
      num: "02",
      title: "Thẩm định hồ sơ pháp lý",
      desc: "GoRent đối soát cà vẹt xe, hạn đăng kiểm và bảo hiểm bắt buộc trong vòng 24 giờ làm việc."
    },
    {
      num: "03",
      title: "Tiếp nhận đơn thuê tự động",
      desc: "Hệ thống tự động kết nối khách hàng thuê xe có nhu cầu trùng với lịch xe rảnh của bạn."
    },
    {
      num: "04",
      title: "Bàn giao xe & Nhận doanh thu",
      desc: "Ký biên bản số bàn giao ngoại quan và nhận tiền quyết toán tự động vào ví sau khi kết thúc chuyến."
    }
  ];

  const faqs = [
    {
      q: "Khi xe xảy ra va chạm hay trầy xước thì xử lý thế nào?",
      a: "Hệ thống giữ lại khoản cọc thế chấp của khách thuê để làm việc với đơn vị bảo hiểm. Đội ngũ bồi thường của GoRent sẽ cùng chủ xe giám định hiện trạng, làm thủ tục bảo hiểm và yêu cầu khách bồi hoàn phần chi phí khấu trừ theo đúng cam kết trong hợp đồng."
    },
    {
      q: "Nếu khách thuê bị phạt nguội vi phạm giao thông thì ai chịu trách nhiệm?",
      a: "Chủ xe có thể gửi thông báo phạt nguội trong lịch sử đơn đã hoàn tất. GoRent đối chiếu biển số, thời gian sử dụng xe và chứng từ trước khi xác định trách nhiệm. Bên được yêu cầu thanh toán có thể khiếu nại."
    },
    {
      q: "Mức phí hoa hồng nền tảng và thuế thu nhập được tính ra sao?",
      a: "GoRent áp dụng mức phí dịch vụ kết nối minh bạch chỉ từ 12% - 15% trên tiền thuê thuần. Nền tảng hỗ trợ kê khai và khấu trừ thuế TNCN/GTGT hộ chủ xe theo đúng quy định của Tổng cục Thuế, xuất biên lai chứng từ điện tử đầy đủ."
    },
    {
      q: "Tôi có thể tạm dừng cho thuê khi gia đình cần dùng xe không?",
      a: "Hoàn toàn được! Bạn có toàn quyền bật/tắt tính năng 'Khóa lịch xe' (Availability Block) trên cổng Chủ xe bất cứ khi nào bạn muốn để phục vụ nhu cầu cá nhân của gia đình."
    }
  ];

  return (
    <div className="sigo-home-container">
      {/* 1. HERO SECTION */}
      <section
        className="sigo-hero-card"
        style={{ background: "linear-gradient(135deg, #094732 0%, #067652 50%, #0a7885 100%)" }}
      >
        <div className="sigo-hero-content">
          <div className="sigo-hero-badge">
            <Sparkles size={16} /> Mạng lưới Đối tác Chủ xe GoRent (P2P)
          </div>
          <h1 className="sigo-hero-title">Gia nhập mạng lưới Chủ xe GoRent — Thu nhập 15 - 35 triệu/tháng</h1>
          <p className="sigo-hero-subtitle">
            Biến xe ô tô nhàn rỗi thành nguồn thu nhập thụ động bền vững. Tiếp cận hơn 15.000 khách thuê định
            danh điện tử (eKYC) uy tín, được bảo vệ bởi gói bảo hiểm 2 chiều và quản lý lịch trình hoàn toàn
            chủ động.
          </p>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 20 }}>
            <button
              type="button"
              className="primary-button"
              style={{ padding: "14px 28px", fontSize: 16, fontWeight: 700 }}
              onClick={onGoToVehicles}
            >
              <Plus size={18} /> Đăng ký xe cho thuê ngay
            </button>
            <button
              type="button"
              className="secondary-button"
              style={{
                padding: "14px 24px",
                fontSize: 15,
                background: "rgba(255,255,255,0.15)",
                color: "#fff",
                borderColor: "rgba(255,255,255,0.3)"
              }}
              onClick={onGoToRentals}
            >
              <Building2 size={18} /> Quản lý đơn thuê ({rentalCount})
            </button>
          </div>

          {/* Quick Metrics */}
          <div className="sigo-trust-badges" style={{ marginTop: 28 }}>
            <div className="sigo-trust-item">
              <Car size={18} className="trust-icon" />
              <div>
                <strong>{vehicleCount} xe đang quản lý</strong>
                <span>Sẵn sàng cho thuê</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <CalendarCheck size={18} className="trust-icon" />
              <div>
                <strong>{rentalCount} chuyến thuê</strong>
                <span>Đã kết nối thành công</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <ShieldCheck size={18} className="trust-icon" />
              <div>
                <strong>Bảo hiểm 2 chiều</strong>
                <span>Bảo vệ tài sản toàn diện</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <Coins size={18} className="trust-icon" />
              <div>
                <strong>Quyết toán T+N</strong>
                <span>Rút tiền 24/7 về ngân hàng</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ESTIMATED EARNINGS TABLE */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Dự toán tài chính</span>
            <h2>Bảng ước tính thu nhập tiềm năng theo dòng xe</h2>
            <p className="muted-copy">
              Thu nhập thực tế trung bình mỗi tháng từ các chủ xe đang hợp tác thành công trên GoRent.
            </p>
          </div>
        </div>

        <div className="sigo-earnings-grid">
          {earnings.map((e) => {
            const Icon = e.icon;
            return (
              <div key={e.type} className="sigo-earning-card">
                <div className="earning-card-top">
                  <div className="earning-icon-wrap">
                    <Icon size={22} />
                  </div>
                  <div>
                    <h3 className="earning-type">{e.type}</h3>
                    <p className="earning-models">{e.models}</p>
                  </div>
                </div>

                <div className="earning-amount-box">
                  <span className="earning-label">Thu nhập dự kiến / tháng:</span>
                  <strong className="earning-val">{e.range}</strong>
                </div>

                <div className="earning-details">
                  <div className="earning-detail-row">
                    <span>Số ngày thuê TB:</span>
                    <strong>{e.avgDays}</strong>
                  </div>
                  <div className="earning-detail-row">
                    <span>Đơn giá ngày gợi ý:</span>
                    <strong>{e.dailyRate}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="primary-button"
                  style={{ width: "100%", marginTop: 14 }}
                  onClick={onGoToVehicles}
                >
                  Đăng ký xe phân khúc này
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. 4 PILLARS OF PARTNER PROTECTION */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Cam kết bảo vệ</span>
            <h2>4 trụ cột an tâm dành cho Chủ xe GoRent</h2>
            <p className="muted-copy">
              Chúng tôi thiết kế hệ thống bảo vệ toàn diện để việc cho thuê xe của bạn trở nên đơn giản và an
              toàn nhất.
            </p>
          </div>
        </div>

        <div className="guide-advantages-grid">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title} className="guide-advantage-card">
                <div className="guide-advantage-icon">
                  <Icon size={22} />
                </div>
                <div>
                  <h3 className="guide-advantage-title">{p.title}</h3>
                  <p className="guide-advantage-desc">{p.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. 4 STEPS TO BECOME OWNER */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Quy trình đơn giản</span>
            <h2>Bắt đầu cho thuê xe chỉ với 4 bước</h2>
            <p className="muted-copy">
              Hệ thống xét duyệt nhanh chóng trong 24 giờ để xe của bạn có thể bắt đầu tạo ra doanh thu ngay.
            </p>
          </div>
        </div>

        <div className="guide-steps-grid">
          {steps.map((st) => (
            <div key={st.num} className="guide-step-card">
              <div className="guide-step-top">
                <span className="guide-step-num">{st.num}</span>
                <div className="guide-step-icon">
                  <Car size={20} />
                </div>
              </div>
              <h3 className="guide-step-title">{st.title}</h3>
              <p className="guide-step-desc">{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. VEHICLE ADMISSION STANDARDS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Tiêu chuẩn kiểm duyệt</span>
            <h2>Tiêu chuẩn xe tham gia mạng lưới GoRent</h2>
            <p className="muted-copy">
              Nhằm đảm bảo an toàn tuyệt đối cho người thuê và giữ gìn uy tín chung của sàn.
            </p>
          </div>
        </div>

        <div className="guide-req-grid">
          <div className="guide-req-card">
            <div className="guide-req-header">
              <div className="guide-req-icon-wrap">
                <Car size={18} />
              </div>
              <div>
                <h3 className="guide-req-title">1. Tình trạng kỹ thuật</h3>
                <span className="guide-req-badge">Bắt buộc</span>
              </div>
            </div>
            <ul className="guide-req-list">
              <li>Xe có năm sản xuất không quá 8 năm (từ 2018 trở lại đây).</li>
              <li>Hệ thống phanh, lốp, đèn và điều hòa hoạt động trơn tru.</li>
              <li>Được bảo dưỡng định kỳ đúng khuyến cáo nhà sản xuất.</li>
            </ul>
          </div>

          <div className="guide-req-card">
            <div className="guide-req-header">
              <div className="guide-req-icon-wrap">
                <FileCheck size={18} />
              </div>
              <div>
                <h3 className="guide-req-title">2. Hồ sơ pháp lý xe</h3>
                <span className="guide-req-badge">Hợp lệ</span>
              </div>
            </div>
            <ul className="guide-req-list">
              <li>Cà vẹt xe (Giấy đăng ký xe) chính chủ hoặc có hợp đồng ủy quyền.</li>
              <li>Giấy chứng nhận kiểm định an toàn (Đăng kiểm) còn hạn trên 3 tháng.</li>
              <li>Bảo hiểm TNDS bắt buộc và bảo hiểm vật chất thân vỏ xe.</li>
            </ul>
          </div>

          <div className="guide-req-card">
            <div className="guide-req-header">
              <div className="guide-req-icon-wrap">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h3 className="guide-req-title">3. Trang bị an toàn & Định vị</h3>
                <span className="guide-req-badge">Bảo mật</span>
              </div>
            </div>
            <ul className="guide-req-list">
              <li>Có lắp thiết bị định vị (GPS) hành trình hoạt động ổn định.</li>
              <li>Vệ sinh nội ngoại thất sạch sẽ, không mùi khó chịu trước khi giao.</li>
              <li>Trang bị sẵn bình chữa cháy mini và lốp dự phòng kèm dụng cụ.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 6. OWNER FAQ */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Hỏi đáp đối tác</span>
            <h2>Câu hỏi thường gặp của Chủ xe (FAQ)</h2>
            <p className="muted-copy">
              Những câu hỏi quan trọng nhất về trách nhiệm pháp lý, bảo hiểm và thanh toán.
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
