import { useState } from "react";
import {
  BadgeCheck,
  Building2,
  CalendarCheck,
  Car,
  ChevronDown,
  FileCheck,
  HandCoins,
  Headphones,
  HelpCircle,
  KeyRound,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  Truck
} from "lucide-react";
import { Link } from "react-router-dom";

export function CustomerGuideSections() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const steps = [
    {
      num: "01",
      title: "Tìm kiếm & Lựa chọn xe",
      icon: Search,
      desc: "Nhập địa điểm nhận xe, thời gian đi – về. Sử dụng bộ lọc giá tiền, số chỗ hoặc tìm kiếm nâng cao theo hộp số, nhiên liệu."
    },
    {
      num: "02",
      title: "Đặt xe & Đặt cọc giữ chỗ",
      icon: CalendarCheck,
      desc: "Kiểm tra báo giá chi tiết gồm tiền thuê, bảo hiểm và thuế giá trị gia tăng (VAT). Đặt cọc 30% giữ chỗ nhanh chóng qua Ví GoRent hoặc VietQR."
    },
    {
      num: "03",
      title: "Nhận xe & Biên bản số",
      icon: KeyRound,
      desc: "Gặp chủ xe hoặc nhận xe tại trạm GoRent (hoặc giao tận nơi). Kiểm tra ngoại quan xe và ký biên bản bàn giao điện tử."
    },
    {
      num: "04",
      title: "Trả xe & Hoàn trả cọc",
      icon: RotateCcw,
      desc: "Bàn giao lại xe theo đúng khung giờ đã hẹn. Tiền cọc thế chấp được hoàn trả tự động vào ví sau khi nghiệm thu hoàn tất."
    }
  ];

  const requirements = [
    {
      icon: FileCheck,
      title: "1. Giấy tờ tùy thân",
      badge: "Bắt buộc",
      items: [
        "CCCD gắn chip còn thời hạn (hoặc Hộ chiếu hợp lệ).",
        "Chụp ảnh mặt trước, mặt sau và ảnh chân dung xác thực trên trang xác minh danh tính (KYC) của GoRent.",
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
      desc: "Kết nối đội xe GoRent (B2C) duyệt ngay, xe đối tác (P2P) đa dạng mẫu mã và tài xế chuyên nghiệp khi bạn cần nghỉ ngơi."
    },
    {
      icon: ShieldCheck,
      title: "Minh bạch cọc thế chấp và thuế giá trị gia tăng (VAT)",
      desc: "Báo giá rõ ràng từng cấu phần, tiền cọc được giữ an toàn và xuất hóa đơn thuế giá trị gia tăng (VAT) điện tử đúng quy định pháp luật."
    },
    {
      icon: Truck,
      title: "Giao nhận xe tận nơi theo tọa độ",
      desc: "Hỗ trợ mang xe đến tận nhà riêng, cơ quan, khách sạn hoặc bến xe/sân bay Tân Sơn Nhất theo yêu cầu của bạn."
    },
    {
      icon: Headphones,
      title: "Bảo hiểm & cứu hộ khẩn cấp (SOS) 24/7",
      desc: "Mọi chuyến đi đều được hỗ trợ gói bảo hiểm thân vỏ & tai nạn cùng đường dây nóng cứu hộ khẩn cấp 1900 6868."
    }
  ];

  const faqs = [
    {
      q: "Thủ tục thuê xe tự lái trên GoRent gồm những gì?",
      a: "Bạn chỉ cần có CCCD gắn chip (hoặc Hộ chiếu), Giấy phép lái xe phù hợp với loại xe thuê (hạng A1/A2 cho xe máy, B1/B2 cho ô tô) và khoản tiền cọc thế chấp (hoặc xe máy chính chủ tương đương). Toàn bộ thủ tục xác minh khách thuê (KYC) được thực hiện trực tuyến nhanh chóng."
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
      a: "Mỗi xe đều có hạn mức di chuyển rõ ràng (ví dụ 250km – 350km/ngày đối với ô tô). Nếu vượt quá, hệ thống sẽ tính phí phát sinh từ 2.000đ – 5.000đ/km tùy dòng xe. Phí quá giờ dao động từ 30.000đ – 150.000đ/giờ và được ghi rõ trên hợp đồng số."
    },
    {
      q: "Tôi có thể nhận xe tại sân bay Tân Sơn Nhất không?",
      a: "Có! GoRent có sẵn trạm bãi xe Tân Bình ngay gần sân bay Tân Sơn Nhất, đồng thời hỗ trợ giao nhận xe tận nơi tại các sảnh ga quốc nội và quốc tế theo giờ hạ cánh của bạn."
    }
  ];

  return (
    <div className="customer-guide-container" aria-label="Hướng dẫn và thông tin thuê xe GoRent">
      {/* 1. How it works / Quy trình 4 bước */}
      <section className="guide-section">
        <div className="guide-section-header">
          <span className="eyebrow">Quy trình đơn giản</span>
          <h2>Thuê xe dễ dàng chỉ với 4 bước</h2>
          <p>Trải nghiệm đặt xe trực tuyến minh bạch, bảo mật và nhanh chóng như nền tảng Sigo hiện đại.</p>
        </div>

        <div className="guide-steps-grid">
          {steps.map((st) => (
            <div key={st.num} className="guide-step-card">
              <div className="guide-step-top">
                <span className="guide-step-number">{st.num}</span>
                <span className="guide-step-icon">
                  <st.icon size={20} />
                </span>
              </div>
              <h3>{st.title}</h3>
              <p>{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Requirements / Thủ tục thuê xe */}
      <section className="guide-section guide-section-alt">
        <div className="guide-section-header">
          <span className="eyebrow">Thủ tục & Điều kiện</span>
          <h2>Giấy tờ cần chuẩn bị khi thuê xe tự lái</h2>
          <p>Tối giản thủ tục giấy tờ, chỉ cần xác thực một lần duy nhất trên hệ thống GoRent.</p>
        </div>

        <div className="guide-requirements-grid">
          {requirements.map((req, idx) => (
            <div key={idx} className="guide-req-card">
              <div className="guide-req-header">
                <div className="guide-req-title-wrap">
                  <req.icon size={22} className="guide-req-icon" />
                  <h3>{req.title}</h3>
                </div>
                <span className="meta-pill">{req.badge}</span>
              </div>
              <ul className="guide-req-list">
                {req.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Why GoRent / Ưu điểm */}
      <section className="guide-section">
        <div className="guide-section-header">
          <span className="eyebrow">Lợi thế cạnh tranh</span>
          <h2>Tại sao hơn 15.000+ khách hàng tin chọn GoRent?</h2>
          <p>Kết nối trọn vẹn mọi nhu cầu di chuyển trên một nền tảng công nghệ số hóa toàn diện.</p>
        </div>

        <div className="guide-advantages-grid">
          {advantages.map((adv, idx) => (
            <div key={idx} className="guide-advantage-card">
              <div className="guide-advantage-icon-wrap">
                <adv.icon size={24} />
              </div>
              <div>
                <h3>{adv.title}</h3>
                <p>{adv.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Partner CTA Banner */}
      <section className="guide-partner-banner">
        <div className="guide-partner-copy">
          <span className="eyebrow" style={{ color: "#a7f3d0" }}>
            Hợp tác đối tác (P2P)
          </span>
          <h2>Bạn đang có xe nhàn rỗi?</h2>
          <p>
            Đăng ký trở thành Đối tác Chủ xe GoRent để gia tăng thu nhập thụ động từ{" "}
            <strong>15 – 35 triệu đồng/tháng</strong>. Hệ thống đối soát doanh thu tự động, bảo hiểm chuyến đi
            và kiểm duyệt khách thuê uy tín.
          </p>
        </div>
        <div className="guide-partner-actions">
          <Link to="/owner" className="primary-button highlight">
            <Building2 size={16} /> Đăng ký cho thuê xe ngay
          </Link>
          <span className="guide-partner-stat">
            <TrendingUp size={14} /> Duyệt hồ sơ xe trong 24 giờ
          </span>
        </div>
      </section>

      {/* 5. FAQ Accordion */}
      <section className="guide-section">
        <div className="guide-section-header">
          <span className="eyebrow">Hỏi đáp</span>
          <h2>Câu hỏi thường gặp (FAQ)</h2>
          <p>Giải đáp nhanh những thắc mắc phổ biến nhất khi đặt thuê xe trên hệ thống.</p>
        </div>

        <div className="guide-faq-list">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className={`guide-faq-item ${isOpen ? "open" : ""}`}>
                <button
                  type="button"
                  className="guide-faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                >
                  <span className="guide-faq-question">
                    <HelpCircle size={17} className="guide-faq-icon" />
                    {faq.q}
                  </span>
                  <ChevronDown
                    size={16}
                    className="guide-faq-arrow"
                    style={{
                      transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 200ms ease"
                    }}
                  />
                </button>
                {isOpen && (
                  <div className="guide-faq-content">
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
