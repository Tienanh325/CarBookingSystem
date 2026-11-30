import { useState } from "react";
import { Building2, Car, Clock, Headphones, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { Brand } from "./Brand";
import { Modal } from "./LiveUI";

type AboutTopic = "overview" | "model" | "deposit" | "safety";

const ABOUT_TABS: { id: AboutTopic; label: string; title: string; summary: string; points: string[] }[] = [
  {
    id: "overview",
    label: "Tổng quan GoRent",
    title: "Nền tảng Thuê xe Trực tuyến Hợp nhất 3-trong-1",
    summary:
      "GoRent xây dựng hệ sinh thái di chuyển hợp nhất tại Việt Nam, kết nối trực tiếp khách thuê với đội xe tự doanh GoRent (B2C), mạng lưới chủ xe đối tác (P2P) và đội ngũ tài xế chuyên nghiệp.",
    points: [
      "Đa dạng phân khúc từ xe máy đô thị, sedan, SUV 5-7 chỗ đến xe điện VinFast hiện đại.",
      "Đặt lịch trực tuyến theo ngày hoặc theo giờ dựa trên quỹ lịch trống thực tế, tự động loại trừ khung giờ bận và bảo dưỡng.",
      "Tích hợp ký quỹ ví điện tử GoRent, thanh toán VietQR, theo dõi GPS trực tiếp và xuất hóa đơn VAT minh bạch."
    ]
  },
  {
    id: "model",
    label: "Mô hình 3-trong-1",
    title: "Kết nối đồng bộ Khách thuê · Chủ xe P2P · Tài xế",
    summary:
      "Thay vì tách rời ứng dụng thuê xe tự lái và thuê xe có tài xế, GoRent hợp nhất toàn bộ hành trình trên cùng một tài khoản và quy trình kiểm soát chất lượng đồng nhất.",
    points: [
      "Đội xe GoRent (B2C): Duyệt đơn tự động ngay lập tức, bảo dưỡng định kỳ theo tiêu chuẩn hãng.",
      "Chủ xe đối tác (P2P): Tối ưu hiệu suất khai thác xe nhàn rỗi với cơ chế đối soát doanh thu T+N và chia sẻ doanh thu rõ ràng.",
      "Thuê xe có tài xế: Khách hàng được miễn hoàn toàn tiền cọc thế chấp xe, điều phối tài xế đã duyệt hồ sơ và xác thực GPLX."
    ]
  },
  {
    id: "deposit",
    label: "Cọc & Thuế VAT",
    title: "Tách bạch hoàn toàn Tiền thuê, Cọc thế chấp & Phụ phí",
    summary:
      "Mọi báo giá trên GoRent đều hiển thị chi tiết từng cấu phần trước khi xác nhận đặt xe, giúp khách thuê và đối tác chủ động tài chính.",
    points: [
      "Tiền cọc thế chấp được giữ an toàn tách biệt với tiền thuê và hoàn trả minh bạch sau biên bản bàn giao trả xe.",
      "Thuế VAT được tính đúng quy định trên phần phí dịch vụ & thuê xe, không cộng dồn lên khoản cọc hoàn lại.",
      "Phụ phí cuối tuần, lễ Tết, vượt km hay quá giờ được công khai ngay trên chi tiết xe và hóa đơn tất toán."
    ]
  },
  {
    id: "safety",
    label: "An toàn & Bảo hiểm",
    title: "Kiểm duyệt KYC, Bảo hiểm chuyến đi & Hỗ trợ SOS 24/7",
    summary:
      "An toàn của khách thuê, chủ xe và tài xế là ưu tiên hàng đầu trong mọi chuyến đi vận hành bởi GoRent.",
    points: [
      "Kiểm tra chéo CCCD và hạng GPLX (A1, B1, B2...) còn hiệu lực trước khi nhận xe tự lái.",
      "Biên bản Check-in / Check-out số ghi nhận hình ảnh tình trạng xe và mức nhiên liệu khi giao nhận.",
      "Trung tâm An toàn & SOS tích hợp sẵn nút báo sự cố khẩn cấp và đường dây nóng hỗ trợ 24/7."
    ]
  }
];

export function SiteFooter({ compact = false }: { compact?: boolean }) {
  const [aboutTopic, setAboutTopic] = useState<AboutTopic | null>(null);
  const currentTab = ABOUT_TABS.find((item) => item.id === aboutTopic) ?? ABOUT_TABS[0];

  const aboutModal = aboutTopic ? (
    <Modal title="Về chúng tôi · GoRent 3-in-1" close={() => setAboutTopic(null)}>
      <div className="about-modal-body">
        <div className="filter-pills" role="tablist" aria-label="Thông tin về GoRent">
          {ABOUT_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={aboutTopic === item.id}
              className={`filter-chip ${aboutTopic === item.id ? "active" : ""}`}
              onClick={() => setAboutTopic(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="about-modal-card">
          <span className="eyebrow">Hồ sơ năng lực & Cam kết GoRent</span>
          <h3>{currentTab.title}</h3>
          <p className="muted-copy">{currentTab.summary}</p>
          <ul className="about-modal-list">
            {currentTab.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>

        <div className="about-modal-meta">
          <div>
            <strong>Trụ sở chính</strong>
            <span>72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh</span>
          </div>
          <div>
            <strong>Tổng đài & SOS 24/7</strong>
            <span>1900 6868 · hotro@gorent.vn</span>
          </div>
        </div>
      </div>
    </Modal>
  ) : null;

  if (compact) {
    return (
      <>
        <footer className="site-footer-compact" aria-label="Thông tin GoRent">
          <div className="site-footer-compact-inner">
            <span>© 2026 GoRent Mobility Vietnam · Thuê xe hợp nhất 3-trong-1</span>
            <div className="site-footer-compact-links">
              <button type="button" className="text-button" onClick={() => setAboutTopic("overview")}>
                Về chúng tôi
              </button>
              <button type="button" className="text-button" onClick={() => setAboutTopic("deposit")}>
                Chính sách cọc & VAT
              </button>
              <span className="muted-copy">Hotline SOS: 1900 6868</span>
            </div>
          </div>
        </footer>
        {aboutModal}
      </>
    );
  }

  return (
    <>
      <footer className="site-footer" aria-label="Chân trang và thông tin về GoRent">
        <div className="site-footer-inner">
          <section className="about-us-banner" aria-labelledby="about-us-heading">
            <div className="about-us-copy">
              <span className="eyebrow">Về chúng tôi · GoRent 3-in-1 Mobility</span>
              <h2 id="about-us-heading">Nền tảng thuê xe hợp nhất, minh bạch từng khoản phí</h2>
              <p>
                GoRent kết nối đội xe tự doanh B2C, mạng lưới chủ xe đối tác P2P và đội ngũ tài xế chuyên
                nghiệp trên một hệ thống thống nhất — kiểm duyệt KYC chặt chẽ, tách bạch cọc thế chấp và hỗ
                trợ vận hành toàn quốc.
              </p>
            </div>
            <div className="about-us-highlights">
              <div className="about-us-badges">
                <span>
                  <ShieldCheck size={15} /> Minh bạch VAT & Cọc
                </span>
                <span>
                  <Car size={15} /> Đội xe B2C + P2P
                </span>
                <span>
                  <Headphones size={15} /> Hỗ trợ SOS 24/7
                </span>
              </div>
              <button type="button" className="secondary-button" onClick={() => setAboutTopic("overview")}>
                <Building2 size={15} /> Tìm hiểu thêm về chúng tôi
              </button>
            </div>
          </section>

          <div className="site-footer-grid">
            <div className="site-footer-col">
              <Brand showTag />
              <p className="site-footer-desc">
                Giải pháp thuê xe tự lái, có tài xế và khai thác xe đối tác minh bạch với quy trình giao nhận
                số hóa tại Việt Nam.
              </p>
              <div className="site-footer-tags">
                <span className="meta-pill">Ô tô 4–7 chỗ</span>
                <span className="meta-pill">Xe máy</span>
                <span className="meta-pill">Xe điện</span>
              </div>
            </div>

            <div className="site-footer-col">
              <h3>Về chúng tôi</h3>
              <ul className="site-footer-links">
                <li>
                  <button type="button" className="footer-link-btn" onClick={() => setAboutTopic("overview")}>
                    Giới thiệu GoRent
                  </button>
                </li>
                <li>
                  <button type="button" className="footer-link-btn" onClick={() => setAboutTopic("model")}>
                    Mô hình 3-trong-1
                  </button>
                </li>
                <li>
                  <button type="button" className="footer-link-btn" onClick={() => setAboutTopic("deposit")}>
                    Chính sách cọc & VAT
                  </button>
                </li>
                <li>
                  <button type="button" className="footer-link-btn" onClick={() => setAboutTopic("safety")}>
                    Tiêu chuẩn an toàn & bảo hiểm
                  </button>
                </li>
              </ul>
            </div>

            <div className="site-footer-col">
              <h3>Dịch vụ GoRent</h3>
              <ul className="site-footer-links muted-list">
                <li>Thuê xe tự lái B2C & P2P</li>
                <li>Thuê xe có tài xế (Miễn cọc xe)</li>
                <li>Giao nhận xe tận nơi theo tọa độ</li>
                <li>Ký gửi & vận hành xe đối tác</li>
              </ul>
            </div>

            <div className="site-footer-col">
              <h3>Liên hệ & Trụ sở</h3>
              <ul className="site-footer-contact">
                <li>
                  <MapPin size={15} />
                  <span>72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh</span>
                </li>
                <li>
                  <Phone size={15} />
                  <span>1900 6868 (Hotline & SOS 24/7)</span>
                </li>
                <li>
                  <Mail size={15} />
                  <span>hotro@gorent.vn</span>
                </li>
                <li>
                  <Clock size={15} />
                  <span>Giao nhận & vận hành: 06:00 – 23:00 mỗi ngày</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="site-footer-bottom">
            <span>© 2026 GoRent Mobility Vietnam. Bảo lưu mọi quyền.</span>
            <span>Công ty Cổ phần Công nghệ GoRent · MST: 0318456789</span>
          </div>
        </div>
      </footer>
      {aboutModal}
    </>
  );
}
