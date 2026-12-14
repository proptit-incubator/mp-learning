# Lớp kỹ năng: thiết kế giai đoạn 1

Ngày 20/11/2026. Hiện thực hóa các tài liệu "Đề xuất phát triển MP Learning" (12/11), "Đánh giá và phương án gọn" (16/11) và [lxp-ky-nang-de-xuat.md](lxp-ky-nang-de-xuat.md). Thiết kế lấy mô hình kỹ năng của Degreed làm chuẩn tham chiếu.

## Nguyên tắc

- **Năng lực làm trung tâm, khóa học giữ nguyên.** Kỹ năng là trục đo mới. Khóa học, giao khóa và chứng chỉ vẫn chạy như cũ và trở thành một cách để lên kỹ năng.
- **Một thước đo chung.** Tiêu chí chấm luyện gọi chính là kỹ năng trong thư viện. AI, L&D và quản lý chấm theo cùng một mô tả mức.
- **Bằng chứng có thứ bậc, hiển thị minh bạch** (như Degreed: Skill Review > Manager > Peer > Self). Hồ sơ hiện mức theo nguồn tin cậy nhất đang có, và hiện cả các nguồn còn lại.
- **AI soạn nháp, người duyệt.** AI viết mô tả mức và chấm luyện gọi. Mức thành thạo tổng hợp bằng quy tắc thống kê đơn giản, không giao cho LLM.

## Mô hình dữ liệu (migration 0055)

| Bảng | Vai trò | Tương ứng Degreed |
|---|---|---|
| `skill` | Kỹ năng của tổ chức: tên, nhóm, mô tả, 4 câu mô tả mức, trạng thái | Skill + level descriptions |
| `job_role` | Vị trí công việc | Role |
| `job_role_skill` | Kỹ năng của vị trí, mức mục tiêu 1–4, cốt lõi hay không | Role skills + target proficiency |
| `employee.job_role_id` | Vị trí hiện tại của nhân viên | Org-assigned skills |
| `course_skill` | Kỹ năng mà khóa học rèn, mức nhắm tới | Content skill tags + proficiency tags |
| `practice_scenario_skill` | Kỹ năng được chấm trong tình huống luyện gọi | (Maestro role-play custom rubric) |
| `skill_rating` | Mỗi lần đánh giá: người, kỹ năng, mức, nguồn, người chấm, cuộc gọi, ghi chú | Skill ratings |

Thang chung 4 mức: **1 Đang học · 2 Cơ bản · 3 Thành thạo · 4 Xuất sắc**. Mỗi kỹ năng có câu mô tả hành vi riêng cho từng mức.

## Nguồn đánh giá và thứ bậc

| Thứ bậc | Nguồn | Tạo ra khi | Cách lấy mức |
|---|---|---|---|
| 1 | `REVIEW`: người chấm cuộc gọi luyện tập | L&D hoặc quản lý nghe lại cuộc gọi và chọn mức cho từng kỹ năng | Lần chấm mới nhất trong 180 ngày |
| 2 | `PRACTICE`: AI chấm luyện gọi | Mỗi cuộc gọi kết thúc ở tình huống có gắn kỹ năng | Trung vị 5 lần gần nhất trong 120 ngày. Tình huống Dễ tối đa mức 2, Trung bình tối đa mức 3. |
| 3 | `MANAGER`: quản lý đánh giá | Quản lý chọn mức trên hồ sơ nhân viên | Lần mới nhất trong 180 ngày |
| 4 | `SELF`: tự đánh giá | Nhân viên tự chọn mức | Lần mới nhất |

Mức hiển thị lấy theo nguồn có thứ bậc cao nhất đang có dữ liệu. Quan sát trực tiếp hành vi trên cuộc gọi được xếp trên đánh giá cảm nhận chung của quản lý, theo đúng tinh thần Degreed đặt bài đánh giá kỹ năng trên đánh giá của quản lý.

## Màn hình

- **Admin/L&D – `/skills`**
  - Thư viện kỹ năng: AI soạn 4 câu mô tả mức.
  - Vị trí: kỹ năng, mức mục tiêu, gán nhân viên.
  - Bản đồ kỹ năng toàn công ty.
- **Khóa học – Cài đặt:** gắn kỹ năng và mức nhắm tới.
- **Luyện gọi – Tình huống:** chọn kỹ năng được chấm. AI chấm từng kỹ năng theo mô tả mức, kèm câu nói làm căn cứ. Người chấm lại chọn mức cho từng kỹ năng.
- **Nhân viên – `/lms/skills`:** "Kỹ năng của tôi" theo vị trí: mức hiện tại so với mục tiêu, các nguồn đánh giá, tự đánh giá, gợi ý luyện gọi và khóa học cho kỹ năng còn thiếu.
- **Quản lý – `/lms/skills/team`:** bản đồ kỹ năng của đội (cây báo cáo), mở hồ sơ từng người, đánh giá kỹ năng.

## Quyền

| Việc | Ai |
|---|---|
| Thư viện kỹ năng, vị trí, gắn kỹ năng cho nội dung | Admin, L&D |
| Gán vị trí cho nhân viên | Admin, L&D, HR |
| Xem hồ sơ kỹ năng | Bản thân; quản lý trong cây báo cáo; Admin, L&D, HR |
| Đánh giá `MANAGER` | Quản lý trong cây báo cáo của nhân viên |
| Đánh giá `REVIEW` | Admin, L&D (người đang chấm lại cuộc gọi luyện tập) |

## Để giai đoạn sau

Đánh giá của đồng nghiệp, lộ trình nhiều loại mục, kiểm tra đầu vào, kiểm tra để gia hạn, ôn tập giãn cách, giao luyện tập, cổng thực hành cho nhân viên mới, công cụ kỹ năng trong MCP.

## Bản làm lại ngày 22/11/2026: một vòng lặp, một thước đo

Bản đầu để hai thước đo chạy song song trong luyện gọi (tiêu chí AI tự đặt tên và mức kỹ năng), và hai trang Luyện gọi, Kỹ năng rời nhau. Bản làm lại sửa như sau:

- **Kỹ năng là tiêu chí chấm duy nhất** của tình huống có gắn kỹ năng. AI chỉ chọn mức cho từng kỹ năng, kèm câu làm căn cứ và một câu gợi ý nói tốt hơn. Điểm và Đạt/Chưa đạt tính bằng công thức từ các mức (`gradePracticeSkills`), không do AI tự cho. Ô tiêu chí tự do trở thành "lưu ý riêng khi chấm"; tình huống chưa gắn kỹ năng vẫn chấm theo ô này.
- **Đạt** khi mọi kỹ năng từ mức cần đạt của độ khó: Dễ cần Cơ bản, Trung bình và Khó cần Thành thạo.
- **Trang luyện tập của nhân viên** (`GET /practice/home`): bài được giao, "Nên luyện tiếp" theo kỹ năng xa mục tiêu nhất (`pickPracticeRecommendations`), danh mục có kỹ năng và tiến độ cá nhân, thẻ kỹ năng của tôi.
- **Giao bài luyện** (`practice_assignment`, migration 0056): L&D giao cho bất kỳ ai, quản lý giao cho cây báo cáo. Cuộc gọi Đạt tự đóng bài được giao.
- **Quản lý nghe lại cuộc gọi của cấp dưới** và chọn mức kỹ năng (nguồn `REVIEW`). Trang Kỹ năng của đội có danh sách việc: kỹ năng nửa đội còn thiếu kèm nút giao, và cuộc gọi chờ nghe lại.
- **Bộ mẫu** gồm 6 kỹ năng có mô tả mức đi cùng 6 tình huống; trợ lý soạn tình huống chọn kỹ năng từ thư viện.

## Bản 07/12/2026: khóa học và kỹ năng cùng một vòng

Thống nhất lại vai trò của khóa học và kỹ năng (migration 0064).

### Khóa học

- Một khóa gồm **lý thuyết** (bài học: slide, video, tài liệu), **bài tập** (trắc nghiệm, tự luận…) và **luyện gọi với AI** (bài học có điều kiện hoàn thành "Đạt luyện gọi").
- Chế độ học thứ ba **Theo chương** (`course.metadata.progressionMode = 'section'`): trong một chương học tự do; chương sau chỉ mở khi mọi bài tập và bài luyện gọi của các chương trước đạt ngưỡng. Bài lý thuyết không chặn.
- Trong khóa Theo chương, bài tập mới mặc định phải đạt 70%.

### Kỹ năng

- **Thư viện kỹ năng** có bảng nhóm kỹ năng riêng (`skill_category`: tên, thứ tự) thay cho ô chữ tự do.
- **Việc làm** (`job_posting`, `job_application`): tin tuyển dụng nội bộ gắn với một vị trí; kỹ năng yêu cầu lấy từ vị trí đó. Nhân viên xem mức sẵn sàng và ứng tuyển.
- **Trang kỹ năng** (`/lms/skills/library/[skillId]`): mô tả mức, mức hiện tại so với mục tiêu, tình huống luyện gọi, bài tập kỹ năng và các khóa học rèn kỹ năng này.
- **Bài tập kỹ năng** (`skill_exercise`, `skill_exercise_attempt`): trắc nghiệm một đáp án, nhiều đáp án và tự luận (AI chấm theo tiêu chí), làm ngoài khóa học, có ngưỡng đạt riêng.

### Nguồn đánh giá mới

| Thứ bậc | Nguồn | Tạo ra khi | Mức ghi nhận | Cửa sổ |
|---|---|---|---|---|
| 4 | `EXERCISE` | Làm đạt một bài tập kỹ năng | Mức của bài tập, tối đa 2 | 365 ngày |
| 5 | `COURSE` | Hoàn thành khóa có gắn kỹ năng (`course_skill`) | Mức khóa nhắm tới, tối đa 2 | 365 ngày |

Thứ bậc đầy đủ: REVIEW > PRACTICE > MANAGER > EXERCISE > COURSE > SELF. Hai nguồn học tập nâng mức hiện tại nhưng không tính là "đã chứng minh": mức sẵn sàng của vị trí và mục kỹ năng trong lộ trình hội nhập vẫn chỉ tính REVIEW và PRACTICE.
