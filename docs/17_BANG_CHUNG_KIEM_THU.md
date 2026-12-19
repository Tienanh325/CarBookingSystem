# Phụ lục kiểm chứng GoRent ngày 17/12/2026

[Quay lại bảng đối chiếu](17_DOI_CHIEU_BAO_CAO_GORENT.md) · Nguồn gốc là các kết quả cục bộ trong cùng thư mục làm việc. Đây là trích đoạn, không phải chứng nhận CI.

## Phạm vi thực thi

| Nhóm | Số lượt đạt | Nguồn, giới hạn |
|---|---:|---|
| Kiểm thử đơn vị backend | 113/113 | 26 tệp, Vitest. |
| Kiểm thử tích hợp backend | 50/50 | [Bộ tích hợp](../backend/tests/integration/critical-flows.integration.test.ts), MySQL và ca tệp cục bộ bật bằng TEST_LOCAL_INTEGRATIONS=1. Redis được để trống trong lần chạy này. Không cộng thêm lần 49 đạt, 1 bỏ qua trước đó. |
| Giao diện và luồng nghiệp vụ đã chạy trước khi đối chiếu | 34 | [Kịch bản cổng người dùng](../frontend/tests/portal-smoke.spec.ts). Có ca dùng API mô phỏng, nhất là SOS, nạp tiền và các nút chuyển trạng thái đơn. |
| Quản trị, tải báo cáo và phân quyền chạy bổ sung | 12 | Ba kịch bản đầu của [portal-smoke](../frontend/tests/portal-smoke.spec.ts) và ba kịch bản [phân quyền](../frontend/tests/rbac.spec.ts), mỗi kịch bản chạy ở hai cấu hình. Mở biểu mẫu và xem lại quyết định không xác nhận mọi thao tác ghi. |
| Xử lý sự kiện chạy bổ sung | 14 | [Bảy kịch bản](../frontend/tests/phase3-realtime.spec.ts) chạy hai cấu hình. Kiểm tra logic cập nhật, không đo tải Socket.IO. |

**Playwright** liệt kê 78 lượt trong ba tệp. Ba lần chạy riêng có 60 lượt đạt, gồm cả các bài kiểm tra logic, trên cấu hình Chromium máy tính và mô phỏng điện thoại. Không suy ra 60 hành trình độc lập hay tỷ lệ bao phủ mã. Không dùng tổng cộng gộp của các bộ làm phần trăm hoàn thành sản phẩm.

**18 lượt chưa có bằng chứng trong tập log này** tương ứng chín kịch bản trên hai cấu hình. Gồm đổi xe và không đến, bảo dưỡng, gán tài xế đồng thời, phát hành bộ chứng từ, điều hướng quản trị sau tách màn hình, đổi mật khẩu, tài xế chuyển trực tuyến, tải các màn hình quản trị không có vai trò kế toán, cập nhật hồ sơ và đăng xuất. Một số nghiệp vụ đã có kiểm thử tích hợp riêng. Chưa kết luận các lượt này thất bại.

Đã kiểm tra định dạng cả hai phần và dựng backend khi đối chiếu. Log gần nhất cũng ghi nhận frontend dựng thành công, kiểm tra mã nguồn hai phần và kiểm tra kiểu backend không báo lỗi. Chưa xác nhận kết quả GitHub Actions mới, chưa thử thanh toán ngân hàng và chưa đo tải hoặc phục hồi.

## Đối chiếu các ca trong bảng 4.1–4.4, trang 217–219

| Mã | Có thể ghi trong báo cáo | Việc cần thêm |
|---|---|---|
| TC-01 | [Kiểm thử đăng nhập](../backend/tests/auth-username-login.test.ts) có xác nhận lược đồ, đăng nhập bằng tên người dùng và kiểm tra cổng. | Ghi rõ kết quả theo từng định danh và mật khẩu sai. Không gán kết quả chung cho mọi tổ hợp. |
| TC-02 | Kiểm tra ranh giới bốn vai trò, quyền theo đơn và quyền tải hồ sơ. | Bổ sung tài khoản nhiều vai trò và phiên đã bị thu hồi khi thay đổi quyền. |
| TC-03, TC-04 | Kiểm tra lịch trùng, bảo dưỡng, thời gian đệm và thu hồi điều kiện tự lái sau lập biên bản. | Chụp trạng thái đơn và số dư trước/sau. Bổ sung trường hợp biên bản thiếu ảnh nếu quy định ảnh bắt buộc. |
| TC-05, TC-06 | Giao dịch lặp chỉ ghi có một lần. [Phân loại đối soát](../backend/tests/payment-reconciliation.test.ts) thử đúng, thiếu, thừa, trùng, hết hạn và không có tham chiếu. | Ghi rõ dữ liệu kiểm thử. Không coi đây là xác nhận thanh toán ngân hàng thật. |
| TC-07–09 | Các bài tích hợp thử yêu cầu gia hạn đồng thời, xung đột với đặt mới hoặc bảo dưỡng và hoàn tác khi thiếu tiền. | Ghi riêng nhánh xe sàn tự duyệt và xe đối tác cần chủ xe duyệt. |
| TC-10, TC-11 | Có luồng tích hợp xe đối tác tự lái và xe công ty có tài xế. | Thêm luồng hoàn chỉnh cho tài xế lái xe riêng, gồm trước và đúng mốc 180 phút, trả xe, quyết toán. |
| TC-12, TC-13 | Có duyệt và từ chối hoàn/rút tiền, kiểm tra sổ cái và tách tiền cọc khỏi doanh thu. | Bổ sung tình huống phí hủy thay đổi trước xác nhận và hiệu quả theo xe, chốt kỳ theo giờ Việt Nam. |
| TC-14 | [Kiểm thử OpenAPI](../backend/tests/openapi-contract.test.ts) so khớp đường dẫn, mã thao tác, tham chiếu và một số hợp đồng chi tiết. | Không chứng minh đủ mọi trường. Bổ sung thân yêu cầu hủy và phản hồi khi thay đổi phí. |
| TC-15 | Có bằng chứng tìm xe, ví, cổng chủ xe, điều hướng tài xế và quản trị trên hai cấu hình. | Đối chiếu 18 lượt còn lại trên bản chốt trước khi kết luận bộ giao diện đầy đủ đã đạt. |
| TC-16 | Có đối chiếu quyền hiển thị và giới hạn vai trò tại frontend cùng kiểm thử tích hợp quyền backend. | Bổ sung minh họa bị từ chối khi gọi thẳng API không có quyền. |

## Đề xuất bổ sung bảng 4.5

| Mã đề xuất | Kịch bản | Kết quả cần kiểm tra |
|---|---|---|
| TC-17 | Phát hành và xác nhận hợp đồng đồng thời | Một bản lưu, kiểm tra quyền và mã băm, không tự sinh nghĩa vụ thanh toán. |
| TC-18 | Đổi xe trước bàn giao | Chỉ đổi sau khi khách đồng ý, kiểm tra lại lịch, giữ xe cũ khi từ chối hoặc hết hạn. |
| TC-19 | Không đến và quá hạn phản hồi | Từ chối xác nhận sớm, không hoàn hoặc giải tỏa tiền hai lần, không xem im lặng là đồng ý. |
| TC-20 | Hủy đồng thời tài xế nhận chuyến hoặc đi đón | Trạng thái đã hủy không bị ghi đè. |
| TC-21 | Kho tệp cục bộ | Từ chối duyệt trước khi tải, đúng quyền đọc, tệp tải lại đúng nội dung. |
| TC-22 | Vị trí không khả dụng | Không gửi tọa độ mẫu, không thông báo thành công. Đây là tiêu chí đề xuất sau khi sửa. |
| TC-23 | Đơn cần xử lý cũ hơn 100 đơn | Còn truy cập được đúng đơn, không lặp và không lộ đơn khác tài khoản. |

## Trích log thực thi

Dòng kết quả dưới đây được lọc từ các log cục bộ, bỏ cảnh báo màu terminal và đường dẫn chạy thử. Các số thứ tự là thứ tự của từng lần chạy.

```text
[flows-unit]
Test Files  26 passed (26)
Tests  113 passed (113)
[flows-local]
Test Files  1 passed (1)
Tests  50 passed (50)
[flows-e2e]
ok  1 [desktop-chromium] · phase3 split customer screens show empty rental and wallet history (8.7s)
ok  2 [mobile-chromium] · phase3 split customer screens show empty rental and wallet history (8.8s)
ok  4 [mobile-chromium] · phase3 history controls request the next and previous page (6.3s)
ok  3 [desktop-chromium] · phase3 history controls request the next and previous page (6.5s)
ok  5 [mobile-chromium] · customer searches available vehicles, sees quote + deposit breakdown, private driver, and checks wallet (8.4s)
ok  6 [desktop-chromium] · customer searches available vehicles, sees quote + deposit breakdown, private driver, and checks wallet (9.5s)
ok  7 [mobile-chromium] · seeded partner owner inspects rentals, vehicles, and wallet (6.1s)
ok  8 [desktop-chromium] · seeded partner owner inspects rentals, vehicles, and wallet (5.1s)
ok 10 [desktop-chromium] · portal SOS opens the active trip and retries a failed alert (8.9s)
ok  9 [mobile-chromium] · portal SOS opens the active trip and retries a failed alert (9.8s)
ok 12 [mobile-chromium] · portal shortcuts driver (7.5s)
ok 11 [desktop-chromium] · portal shortcuts driver (10.7s)
ok 13 [mobile-chromium] · portal shortcuts owner (6.7s)
ok 14 [desktop-chromium] · portal shortcuts owner (8.0s)
ok 15 [mobile-chromium] · portal shortcuts customer (9.9s)
ok 16 [desktop-chromium] · portal shortcuts customer (8.4s)
ok 17 [mobile-chromium] · workflow receives a car through the check-in endpoint (4.6s)
ok 18 [desktop-chromium] · workflow receives a car through the check-in endpoint (3.9s)
ok 19 [mobile-chromium] · workflow reviews proposed charges before settlement (3.3s)
ok 20 [desktop-chromium] · workflow reviews proposed charges before settlement (3.4s)
ok 21 [mobile-chromium] · workflow reviews proposed charges before dispute (3.8s)
ok 22 [desktop-chromium] · workflow reviews proposed charges before dispute (3.3s)
ok 23 [mobile-chromium] · workflow confirms server cancellation quote (3.1s)
ok 24 [desktop-chromium] · workflow confirms server cancellation quote (3.3s)
ok 25 [mobile-chromium] · workflow expired payment only refreshes status (2.8s)
ok 26 [desktop-chromium] · workflow expired payment only refreshes status (3.1s)
ok 27 [mobile-chromium] · workflow blocks duplicate pending extension (2.4s)
ok 28 [desktop-chromium] · workflow blocks duplicate pending extension (2.5s)
ok 29 [mobile-chromium] · workflow owner reviews extension false (2.3s)
ok 30 [desktop-chromium] · workflow owner reviews extension false (2.6s)
ok 31 [mobile-chromium] · workflow owner reviews extension true (3.0s)
ok 32 [desktop-chromium] · workflow owner reviews extension true (2.5s)
ok 33 [mobile-chromium] · workflow checks document fields and wallet top-up without sending money (2.8s)
ok 34 [desktop-chromium] · workflow checks document fields and wallet top-up without sending money (4.2s)
34 passed (1.6m)
[report-e2e]
ok  1 [desktop-chromium] · ADMIN sees all operations sections backed by its API permissions (37ms)
ok  3 [desktop-chromium] · customer, owner, and driver roles do not unlock the operations portal (11ms)
ok  4 [desktop-chromium] · privileged controls match backend mutation permissions (32ms)
ok  2 [desktop-chromium] · admin checks every section for API and rendering errors (36.6s)
ok  6 [desktop-chromium] · admin monthly finance download and Vietnamese error feedback (8.1s)
ok  7 [desktop-chromium] · phase4.4 admin filters vehicle performance and exports the selected month (7.2s)
ok  5 [mobile-chromium] · admin checks every section for API and rendering errors (52.0s)
ok  8 [mobile-chromium] · admin monthly finance download and Vietnamese error feedback (3.9s)
ok  9 [mobile-chromium] · phase4.4 admin filters vehicle performance and exports the selected month (5.3s)
ok 10 [mobile-chromium] · ADMIN sees all operations sections backed by its API permissions (17ms)
ok 11 [mobile-chromium] · customer, owner, and driver roles do not unlock the operations portal (5ms)
ok 12 [mobile-chromium] · privileged controls match backend mutation permissions (29ms)
12 passed (1.2m)
[report-events]
ok  1 [desktop-chromium] · phase4.3 operation events refresh affected rentals, dossiers and notifications (13ms)
ok  2 [mobile-chromium] · phase4.3 operation events refresh affected rentals, dossiers and notifications (13ms)
ok  3 [desktop-chromium] · phase4 document events refresh only the matching dossier (11ms)
ok  4 [mobile-chromium] · phase4 document events refresh only the matching dossier (10ms)
ok  6 [mobile-chromium] · phase3 GPS patches only location and ignores stale updates (4ms)
ok  5 [desktop-chromium] · phase3 GPS patches only location and ignores stale updates (4ms)
ok  7 [mobile-chromium] · resource-specific realtime updates › isolates GPS from wallets, lists and unrelated rentals (4ms)
ok  8 [desktop-chromium] · resource-specific realtime updates › isolates GPS from wallets, lists and unrelated rentals (4ms)
ok  9 [mobile-chromium] · resource-specific realtime updates › isolates chat, notifications and wallet events (5ms)
ok 10 [desktop-chromium] · resource-specific realtime updates › isolates chat, notifications and wallet events (6ms)
ok 11 [mobile-chromium] · resource-specific realtime updates › joins only rental resources (3ms)
ok 12 [desktop-chromium] · resource-specific realtime updates › joins only rental resources (3ms)
ok 13 [mobile-chromium] · resource-specific realtime updates › coalesces bursts without starvation and cancels work on cleanup (115ms)
ok 14 [desktop-chromium] · resource-specific realtime updates › coalesces bursts without starvation and cancels work on cleanup (113ms)
14 passed (1.2s)
```
