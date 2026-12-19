import { useState } from "react";
import {
  BadgeCheck,
  CarFront,
  ChevronDown,
  Clock,
  Coins,
  FileCheck,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Zap
} from "lucide-react";

export interface DriverHomeViewProps {
  onGoToAssignments: () => void;
  onGoToAssets: () => void;
  isOnline: boolean;
  onToggleOnline: () => void;
  assignmentCount: number;
}

export function DriverHomeView({
  onGoToAssignments,
  onGoToAssets,
  isOnline,
  onToggleOnline,
  assignmentCount
}: DriverHomeViewProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const driverBenefits = [
    {
      icon: CarFront,
      title: "100% Miễn cọc xe máy & ô tô",
      desc: "Khác với khách tự lái phải đặt cọc thế chấp, tài xế GoRent được bàn giao xe để làm việc mà không phải ứng tiền ký quỹ."
    },
    {
      icon: Coins,
      title: "Thu nhập ổn định & Thưởng 5 sao",
      desc: "Thù lao theo chuyến/ngày rõ ràng, cộng tiền ngay vào ví sau chuyến. Thưởng nóng định kỳ cho tài xế đạt chuẩn 5 sao."
    },
    {
      icon: ShieldAlert,
      title: "Hỗ trợ khẩn cấp (SOS) 24/7",
      desc: "Đường dây cứu hộ trực tiếp kết nối trung tâm điều hành. Luôn có đội phản ứng nhanh hỗ trợ khi gặp sự cố trên đường."
    },
    {
      icon: Clock,
      title: "Chủ động thời gian nhận cuốc",
      desc: "Tự do chuyển đổi trạng thái 'Trực tuyến' để nhận chuyến hoặc 'Nghỉ' khi có lịch bận riêng của gia đình."
    }
  ];

  const steps = [
    {
      num: "01",
      title: "Bật trạng thái 'Trực tuyến'",
      desc: "Đăng nhập cổng Tài xế, kiểm tra kết nối mạng và chuyển trạng thái sang Trực tuyến để sẵn sàng nhận cuốc."
    },
    {
      num: "02",
      title: "Tiếp nhận lịch điều phối",
      desc: "Hệ thống thông báo chuyến thuê có tài xế hoặc nhiệm vụ giao nhận xe tận nơi theo thời gian và lộ trình cụ thể."
    },
    {
      num: "03",
      title: "Đón khách & Lái xe an toàn",
      desc: "Liên hệ khách hàng trước 30 phút, đón đúng giờ tại điểm hẹn, phục vụ lịch thiệp và hỗ trợ sắp xếp hành lý."
    },
    {
      num: "04",
      title: "Hoàn thành & Nhận thù lao",
      desc: "Ký biên bản điện tử kết thúc chuyến đi, nhận đánh giá độ hài lòng từ khách và thù lao được cộng ngay vào ví."
    }
  ];

  const standards = [
    {
      title: "1. Bằng lái & Hồ sơ pháp lý",
      badge: "Bắt buộc",
      icon: BadgeCheck,
      items: [
        "Giấy phép lái xe hạng B2, C, D hoặc E còn hiệu lực tối thiểu 6 tháng.",
        "Căn cước công dân gắn chip hợp lệ và đã hoàn tất xác minh danh tính (KYC).",
        "Lý lịch tư pháp trong sạch, không có tiền án tiền sự."
      ]
    },
    {
      title: "2. Tác phong & Chuẩn mực 5 sao",
      badge: "Chuẩn mực",
      icon: Star,
      items: [
        "Trang phục lịch sự, chỉnh tề (áo sơ mi/áo thun có cổ, quần dài, giày kín mũi).",
        "Thái độ niềm nở, ân cần, tôn trọng không gian riêng tư của khách hàng.",
        "Không hút thuốc, không ăn uống thực phẩm có mùi trong xe khi đón khách."
      ]
    },
    {
      title: "3. An toàn giao thông tuyệt đối",
      badge: "Nghiêm ngặt",
      icon: ShieldCheck,
      items: [
        "Nghiêm cấm tuyệt đối việc sử dụng rượu, bia, chất kích thích khi lái xe.",
        "Tuân thủ đúng tốc độ cho phép, thắt dây an toàn và giữ khoảng cách quy định.",
        "Kiểm tra lốp, phanh, nhiên liệu trước khi xuất phát đón khách."
      ]
    }
  ];

  const faqs = [
    {
      q: "Tài xế có phải tự ứng tiền xăng xe hay vé cầu đường không?",
      a: "Tùy thuộc vào gói thuê xe: Đối với gói thuê có tài xế trọn gói, chi phí xăng dầu và phí BOT cầu đường đã được tính toán trong hợp đồng hoặc khách hàng thanh toán trực tiếp. Nếu có phát sinh ngoài dự kiến, tài xế chỉ cần lưu lại hóa đơn thuế giá trị gia tăng (VAT) để hoàn tiền lại ngay trên hệ thống."
    },
    {
      q: "Tiền thù lao chuyến đi được tính và chi trả như thế nào?",
      a: "Thù lao tính theo ngày làm việc hoặc theo giờ và km di chuyển thực tế. Sau khi khách hàng ký biên bản điện tử hoàn thành chuyến, tiền thù lao sẽ được cộng ngay lập tức vào Ví tài xế trên hệ thống và bạn có thể rút về tài khoản ngân hàng bất kỳ lúc nào."
    },
    {
      q: "Nếu xe gặp sự cố kỹ thuật hoặc va chạm trên đường thì tài xế phải làm gì?",
      a: "Bạn chỉ cần giữ bình tĩnh, bấm nút 'Cảnh báo khẩn cấp (SOS)' trên màn hình cổng Tài xế hoặc gọi ngay tổng đài khẩn cấp 1900 6868. Trung tâm điều hành GoRent sẽ điều xe cứu hộ đến hỗ trợ và cử đội phản ứng nhanh xử lý mọi thủ tục bảo hiểm thay bạn."
    },
    {
      q: "Làm thế nào để nâng cao thu nhập và nhận được nhiều chuyến hơn?",
      a: "Tài xế duy trì tỷ lệ nhận chuyến cao, luôn đúng giờ và nhận được nhiều đánh giá 5 sao từ khách hàng sẽ được hệ thống ưu tiên xếp lịch cho các chuyến thuê dài ngày hoặc tour du lịch liên tỉnh có mức thù lao và tiền thưởng rất hấp dẫn."
    }
  ];

  return (
    <div className="sigo-home-container">
      {/* 1. HERO SECTION */}
      <section
        className="sigo-hero-card"
        style={{ background: "linear-gradient(135deg, #0d3830 0%, #067652 50%, #15803d 100%)" }}
      >
        <div className="sigo-hero-content">
          <div className="sigo-hero-badge">
            <Sparkles size={16} /> Đội ngũ Tài xế Chuyên nghiệp GoRent
          </div>
          <h1 className="sigo-hero-title">
            Đồng hành cùng GoRent — Đội ngũ Tài xế Chuyên nghiệp & Thu nhập vững vàng
          </h1>
          <p className="sigo-hero-subtitle">
            Cơ hội nghề nghiệp linh hoạt cho tài xế có bằng B2 trở lên. 100% không cần đặt cọc xe, tiếp nhận
            chuyến thuê có tài xế & nhiệm vụ giao nhận xe với mức thù lao minh bạch, hỗ trợ bảo hiểm và cứu hộ
            khẩn cấp (SOS) 24/7.
          </p>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 20 }}>
            <button
              type="button"
              className="primary-button"
              style={{ padding: "14px 28px", fontSize: 16, fontWeight: 700 }}
              onClick={onGoToAssignments}
            >
              <CarFront size={18} /> Xem lịch điều phối ({assignmentCount})
            </button>
            <button
              type="button"
              className={`secondary-button ${isOnline ? "online-glow" : ""}`}
              style={{
                padding: "14px 24px",
                fontSize: 15,
                background: isOnline ? "#059669" : "rgba(255,255,255,0.15)",
                color: "#fff",
                borderColor: isOnline ? "#10b981" : "rgba(255,255,255,0.3)"
              }}
              onClick={onToggleOnline}
            >
              <Zap size={18} /> {isOnline ? "Đang Online (Sẵn sàng)" : "Kích hoạt nhận cuốc"}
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
              onClick={onGoToAssets}
            >
              <FileCheck size={18} /> Hồ sơ GPLX
            </button>
          </div>

          {/* Quick Metrics */}
          <div className="sigo-trust-badges" style={{ marginTop: 28 }}>
            <div className="sigo-trust-item">
              <CarFront size={18} className="trust-icon" />
              <div>
                <strong>100% Miễn cọc xe</strong>
                <span>Không phải bỏ vốn ký quỹ</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <Coins size={18} className="trust-icon" />
              <div>
                <strong>Thù lao minh bạch</strong>
                <span>Nhận tiền ngay sau chuyến</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <ShieldAlert size={18} className="trust-icon" />
              <div>
                <strong>Hỗ trợ khẩn cấp (SOS) 24/7</strong>
                <span>Tổng đài luôn đồng hành</span>
              </div>
            </div>
            <div className="sigo-trust-item">
              <Star size={18} className="trust-icon" />
              <div>
                <strong>Thưởng đánh giá 5 sao</strong>
                <span>Tăng thu nhập định kỳ</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 4 BENEFITS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Quyền lợi tài xế</span>
            <h2>Tại sao nên đồng hành cùng GoRent?</h2>
            <p className="muted-copy">
              Chúng tôi tôn trọng công sức của bạn và cam kết mang lại môi trường làm việc chuyên nghiệp, nhân
              văn.
            </p>
          </div>
        </div>

        <div className="guide-advantages-grid">
          {driverBenefits.map((b) => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="guide-advantage-card">
                <div className="guide-advantage-icon">
                  <Icon size={22} />
                </div>
                <div>
                  <h3 className="guide-advantage-title">{b.title}</h3>
                  <p className="guide-advantage-desc">{b.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. 4 STEPS TO WORK */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Quy trình vận hành</span>
            <h2>Quy trình nhận & phục vụ chuyến đi 4 bước</h2>
            <p className="muted-copy">Rõ ràng, mạch lạc và được tối ưu hóa qua ứng dụng công nghệ GoRent.</p>
          </div>
        </div>

        <div className="guide-steps-grid">
          {steps.map((st) => (
            <div key={st.num} className="guide-step-card">
              <div className="guide-step-top">
                <span className="guide-step-num">{st.num}</span>
                <div className="guide-step-icon">
                  <CarFront size={20} />
                </div>
              </div>
              <h3 className="guide-step-title">{st.title}</h3>
              <p className="guide-step-desc">{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. 5-STAR STANDARDS */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Tiêu chuẩn dịch vụ</span>
            <h2>Tiêu chuẩn Tài xế 5 sao GoRent</h2>
            <p className="muted-copy">
              Tạo dựng niềm tin bền vững với khách hàng thuê xe thông qua chất lượng phục vụ đỉnh cao.
            </p>
          </div>
        </div>

        <div className="guide-req-grid">
          {standards.map((std) => {
            const Icon = std.icon;
            return (
              <div key={std.title} className="guide-req-card">
                <div className="guide-req-header">
                  <div className="guide-req-icon-wrap">
                    <Icon size={18} />
                  </div>
                  <div>
                    <h3 className="guide-req-title">{std.title}</h3>
                    <span className="guide-req-badge">{std.badge}</span>
                  </div>
                </div>
                <ul className="guide-req-list">
                  {std.items.map((it, idx) => (
                    <li key={idx}>{it}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. DRIVER FAQ */}
      <section className="sigo-section">
        <div className="sigo-section-header">
          <div>
            <span className="eyebrow">Hỏi đáp tài xế</span>
            <h2>Câu hỏi thường gặp của Tài xế (FAQ)</h2>
            <p className="muted-copy">
              Giải đáp thắc mắc về điều phối chuyến, chi phí phát sinh và cách tính thù lao.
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
