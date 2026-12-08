# PRD: Lộ trình hội nhập (Lộ trình)

## Trạng thái

- Đang triển khai (v1 đã dựng: quản trị lộ trình, giao cho nhân viên, trang lộ trình của nhân viên và tiến độ cho quản lý; v2 đã dựng: lộ trình phát triển, nhân viên tự tham gia, gợi ý theo vị trí, thông báo khi được giao)

## Mục đích

Gom mọi thứ một nhân viên mới phải hoàn thành để sẵn sàng đi làm vào một chỗ. Một lộ trình gồm khóa học và kỹ năng, chia theo giai đoạn có thứ tự. Lộ trình điển hình có ba giai đoạn:

1. Hội nhập văn hóa MPT
2. Kiến thức chung về ngành
3. Kiến thức riêng cho dự án

L&D dựng lộ trình một lần, HR hoặc L&D giao cho từng đợt nhân viên mới. Nhân viên thấy ngay việc tiếp theo cần làm và biết khi nào mình "Sẵn sàng đi làm". Quản lý thấy nhân viên dưới quyền đang ở đâu.

Tên trong mã: `onboarding path`. Tên trên giao diện: "Lộ trình" (tiếng Anh: "Learning path").

Từ v2 có hai loại lộ trình (`kind`):

- **Hội nhập** (`ONBOARDING`): cho nhân viên mới, như mô tả ở trên. Hoàn thành thì nhãn là "Sẵn sàng đi làm".
- **Phát triển** (`DEVELOPMENT`): cho mọi nhân viên muốn nâng cao kỹ năng (LXP). Tạo sẵn một giai đoạn loại STEP ("Bước học"). Hoàn thành thì nhãn là "Hoàn thành lộ trình".

## Vấn đề hiện tại

- Khóa học được giao rời rạc từng khóa. Nhân viên mới không thấy bức tranh tổng thể và không biết học gì trước.
- Vị trí công việc (`job_role`) chỉ mô tả kỹ năng cần có, không nói phải học khóa nào để đạt.
- Không có trạng thái "đã sẵn sàng đi làm" gộp cả khóa học lẫn kỹ năng.

## Quyết định đã chốt

1. **Thực thể mới, độc lập.** Không dùng lại `program` hay bản nháp `prd/learning-paths` (gói khóa công khai, khái niệm khác). Lộ trình có thể gắn với một vị trí công việc (`job_role`) mà nó chuẩn bị cho.
2. **Giai đoạn mặc định không lưu chữ.** Tạo lộ trình sẽ tạo sẵn ba giai đoạn CULTURE, INDUSTRY, PROJECT với tên rỗng. Giao diện hiển thị tên dịch theo loại khi tên rỗng. Mỗi giai đoạn bắt buộc thuộc một trong ba loại này; giai đoạn thêm mới mặc định là PROJECT và admin đổi được loại. Admin đặt được tên riêng cho mọi giai đoạn.
3. **Hai loại mục.** COURSE: một khóa học bất kỳ của tổ chức, không phải khóa mẫu. SKILL: một kỹ năng của tổ chức kèm mức mục tiêu 1–4. Mỗi mục có cờ bắt buộc (mặc định bắt buộc). Một khóa học hoặc kỹ năng chỉ xuất hiện một lần trong một lộ trình.
4. **Giao lộ trình là giao khóa.** Khi lộ trình đang áp dụng, giao lộ trình cho nhân viên (và mỗi lần lưu cấu trúc sau đó) sẽ giao mọi khóa học đang hoạt động trong lộ trình qua luồng giao khóa hiện có, kèm hạn hoàn thành của nhân viên. Email, webhook và bộ đếm vẫn chạy như giao khóa thường. Nhân viên đã có lượt giao thì bỏ qua. Bỏ nhân viên hoặc bỏ mục khỏi lộ trình không xóa lượt giao hay tiến độ học.
5. **Không khóa giai đoạn ở v1.** Giai đoạn là thứ tự gợi ý. Nhân viên thấy trạng thái từng giai đoạn (Hoàn thành / Đang học / Chưa bắt đầu) và mục bắt buộc tiếp theo được làm nổi bật.
6. **Tiến độ tính khi đọc, không lưu.**
   - Mục khóa học xong khi lượt giao ở trạng thái hoàn thành (hoặc được miễn). Kèm phần trăm bài học, bài tập đã xong.
   - Mục kỹ năng xong khi mức hiện tại đạt mục tiêu từ nguồn đã xác thực, cùng cách tính với lộ trình vị trí công việc (`skillJourneyStatus`, `isSkillProven`).
   - Phần trăm lộ trình = mục bắt buộc đã xong / mục bắt buộc. "Sẵn sàng đi làm" khi mọi mục bắt buộc đã xong.
7. **Quyền.**
   - Dựng, sửa, xóa lộ trình: Admin, L&D (`canManageCourses`).
   - Giao lộ trình cho nhân viên: Admin, L&D, HR (`canAssignTraining`).
   - Xem tiến độ nhân viên: Admin, L&D, HR (`canViewOrgReports`) xem mọi người; quản lý chỉ xem nhân viên trong cây báo cáo của mình.
   - Nhân viên chỉ thấy lộ trình đang áp dụng mà mình được giao hoặc đã tự tham gia, và lộ trình mở trong mục Khám phá.
8. **Tự tham gia (v2).** Admin bật "Cho phép nhân viên tự tham gia" (`is_open`). Lộ trình đang áp dụng và mở hiện trong mục **Khám phá lộ trình** của mọi nhân viên đang làm việc. Tham gia sẽ thêm nhân viên với `source = SELF` và ghi danh họ vào các khóa học đang hoạt động của lộ trình dưới dạng tự ghi danh, không có hạn hoàn thành và không gửi email. Nhân viên rời được lộ trình tự tham gia; lượt ghi danh và tiến độ vẫn giữ. Lộ trình được giao (`source = ASSIGNED`) thì không rời được (lỗi `ONBOARDING_PATH_ASSIGNED`). Khi HR hoặc L&D giao lộ trình cho người đã tự tham gia, thành viên chuyển sang ASSIGNED.
9. **Gợi ý theo vị trí (v2).** Lộ trình mở gắn với đúng vị trí công việc của nhân viên được đánh dấu "Gợi ý cho bạn" và xếp lên đầu.
10. **Thông báo (v2).** Khi lộ trình đang áp dụng được giao (hoặc được kích hoạt khi đã có nhân viên), mỗi nhân viên được giao nhận một thông báo trong app loại `PATH_ASSIGNED`, mỗi lộ trình một lần.

## Mô hình dữ liệu

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `onboarding_path` | `organization_id`, `title`, `description`, `job_role_id` (null khi xóa vị trí), `target_days` 1–365, `status` DRAFT / ACTIVE / ARCHIVED, `kind` ONBOARDING / DEVELOPMENT, `is_open`, `created_by` | Chỉ mục riêng cho lộ trình mở đang áp dụng |
| `onboarding_path_stage` | `path_id`, `kind` CULTURE / INDUSTRY / PROJECT / STEP, `title` (rỗng = tên theo loại), `description`, `position` | Xóa theo lộ trình |
| `onboarding_path_item` | `stage_id`, `kind` COURSE / SKILL, `course_id` hoặc `skill_id`, `target_level` 1–4 chỉ cho SKILL, `is_required`, `position` | Ràng buộc kiểm tra đúng một đích theo loại |
| `onboarding_path_member` | khóa `path_id` + `employee_id`, `assigned_by`, `due_date` (ngày), `source` ASSIGNED / SELF, `created_at` | |

Cấu trúc lưu một lần cho cả cây: giai đoạn và mục có `id` thì cập nhật, không có thì thêm, thiếu trong yêu cầu thì xóa. Vị trí lấy theo thứ tự mảng. Tối đa 12 giai đoạn và 60 mục.

## API

Gắn ở `/onboarding-paths`, cần đăng nhập và là thành viên tổ chức.

| Phương thức | Đường dẫn | Dùng cho |
| --- | --- | --- |
| GET | `/` | Danh sách lộ trình kèm số giai đoạn, khóa học, kỹ năng, nhân viên |
| POST | `/` | Tạo lộ trình với ba giai đoạn mặc định |
| GET | `/me` | Lộ trình của tôi kèm tiến độ |
| GET | `/me/:pathId` | Chi tiết lộ trình của tôi: giai đoạn, mục, tiến độ, mục tiếp theo |
| GET | `/explore` | Lộ trình mở chưa tham gia, kèm cờ gợi ý theo vị trí |
| POST | `/me/:pathId/join` | Tự tham gia lộ trình mở |
| DELETE | `/me/:pathId` | Rời lộ trình tự tham gia |
| GET | `/:pathId` | Chi tiết để quản trị, kèm quyền của người xem |
| PUT | `/:pathId` | Sửa thông tin, trạng thái |
| DELETE | `/:pathId` | Xóa lộ trình |
| PUT | `/:pathId/structure` | Lưu toàn bộ giai đoạn và mục |
| GET | `/:pathId/members` | Nhân viên kèm phần trăm, số mục xong, sẵn sàng, quá hạn |
| PUT | `/:pathId/members` | Thêm, bỏ nhân viên, đặt hạn hoàn thành |

## Luồng quản trị

1. L&D vào **Lộ trình** (nhóm Nội dung) và bấm **Tạo lộ trình**: chọn loại (Hội nhập hoặc Phát triển), nhập tên, mô tả, vị trí công việc, số ngày mục tiêu. Lộ trình mới ở trạng thái Bản nháp với ba giai đoạn mặc định.
2. Tab **Cấu trúc**: sửa thông tin và trạng thái; với mỗi giai đoạn đặt tên, mô tả, đổi thứ tự, xóa; thêm giai đoạn tùy chỉnh; trong giai đoạn bấm **Thêm khóa học** hoặc **Thêm kỹ năng** (chọn mức mục tiêu), bật tắt **Bắt buộc**, đổi thứ tự, bỏ mục. Bấm **Lưu** một lần cho cả trang.
3. Chuyển trạng thái sang **Đang áp dụng**: nhân viên đã được giao lộ trình được giao các khóa học trong đó.
4. Tab **Nhân viên**: bấm **Giao lộ trình**, tìm nhân viên, chọn hạn hoàn thành, thêm từng người hoặc thêm tất cả. Bảng hiện phòng ban, hạn hoàn thành, thanh tiến độ, nhãn Sẵn sàng đi làm và Quá hạn.

## Luồng nhân viên

1. Mục **Lộ trình** trên thanh bên (sau Học tập của tôi) liệt kê lộ trình được giao: vòng tiến độ, hạn hoàn thành, số giai đoạn đã xong, nhãn Sẵn sàng đi làm hoặc Quá hạn.
2. Trang lộ trình: phần đầu có vị trí, hạn hoàn thành, phần trăm và nhãn Sẵn sàng đi làm; khối **Việc tiếp theo** dẫn tới mục bắt buộc đầu tiên chưa xong; dòng thời gian các giai đoạn với trạng thái và các mục:
   - Khóa học: ảnh, tên, thanh tiến độ, trạng thái lượt giao, mở trang học tiếp của khóa.
   - Kỹ năng: biểu tượng, tên, mức hiện tại so với mục tiêu, trạng thái chứng minh, mở trang Kỹ năng.
   - Mục không bắt buộc có nhãn "Không bắt buộc".
3. Bên dưới là mục **Khám phá lộ trình**: thẻ lộ trình mở với loại, nhãn Gợi ý cho bạn, số khóa học, kỹ năng, người đang học và nút **Tham gia**. Trang lộ trình tự tham gia có nút **Rời lộ trình**.
4. Quản lý thấy thêm khối **Tiến độ của đội** để xem nhân viên dưới quyền trên từng lộ trình đang áp dụng.

## Ngoài phạm vi v1

- Khóa giai đoạn (phải xong giai đoạn trước mới mở giai đoạn sau).
- Chứng chỉ hoàn thành lộ trình.
- Tự động giao lộ trình theo vị trí công việc hoặc ngày vào làm (v2 chỉ gợi ý theo vị trí).
- Đồng bộ hạn hoàn thành của lượt giao khóa đã có khi đổi hạn của nhân viên trên lộ trình.
- Nhắc việc và email riêng cho lộ trình (đang dùng email giao khóa).
- Báo cáo tổng hợp nhiều lộ trình.
