# PRD: Vị trí công việc, chứng chỉ vị trí và việc đang tuyển

## Trạng thái

- Bản nháp (đã có prototype cho phía người học, chờ duyệt các quyết định tạm ở mục 5)

## Prototype là nguồn chuẩn về UX

**UX phía người học lấy theo prototype.** Khi tài liệu này và prototype khác nhau về một chi tiết giao diện, prototype đúng, trừ các điểm lệch đã ghi rõ ở cuối mục này.

**Bắt đầu ở đây:**

```
prototypes/skill-journey/index.html
```

Thanh đen cuối trang chuyển giữa ba trạng thái của cùng một người: Đang luyện, Đủ điều kiện, Đã có chứng chỉ.

| Màn hình | Vị trí trong prototype |
| --- | --- |
| Danh sách vị trí công việc | Bấm "Tất cả vị trí" |
| Vị trí · tab Lộ trình (việc hôm nay, sáu kỹ năng, ca làm thử, chứng chỉ, bằng chứng nghe được) | Tab "Lộ trình" |
| Vị trí · tab Luyện gọi (tình huống theo kỹ năng, kiến thức cần có, ca làm thử) | Tab "Luyện gọi" |
| Vị trí · tab Việc đang tuyển (lưu việc, báo việc mới, ứng tuyển bằng chứng chỉ) | Tab "Việc đang tuyển" |

**Chưa có prototype:** màn hình quản trị (doanh nghiệp, việc đang tuyển, đơn ứng tuyển, hàng chờ nghe lại ca làm thử), trang hồ sơ gửi doanh nghiệp, màn hình đang làm ca làm thử. Cần dựng trước khi bắt đầu giai đoạn tương ứng.

**Điểm prototype lệch với phạm vi:**

- Prototype cho kỹ năng "Nắm quy trình và quy định tổng đài" được chứng minh bằng bài kiểm tra. Loại bằng chứng này thuộc Giai đoạn 4; trước đó kỹ năng kiến thức được chấm qua cuộc gọi như mọi kỹ năng khác.
- Trình phát ghi âm trong prototype chỉ chạy thanh sóng. Bản thật dùng trình phát ghi âm đã có ở trang kết quả cuộc gọi.
- Prototype chỉ có giao diện sáng và biểu tượng vẽ gần giống Lucide. Bản thật dùng thành phần của `packages/ui` và hỗ trợ giao diện tối như các trang khác.

## Mục đích

Đổi đơn vị giá trị của nền tảng từ "khóa đã hoàn thành" sang "việc đã chứng minh làm được". Người học chọn một vị trí công việc, chứng minh từng kỹ năng của vị trí bằng cuộc gọi luyện tập, qua một ca làm thử có người nghe lại và nhận chứng chỉ vị trí. Khi doanh nghiệp có việc cần tuyển cho vị trí đó, người học đã có sẵn chứng chỉ để ứng tuyển, và doanh nghiệp nghe được bằng chứng thay vì chỉ đọc một tờ giấy.

Lĩnh vực đầu tiên: chăm sóc khách hàng và bán hàng qua tổng đài.

## Vấn đề hiện tại

- Trang tổng quan của người học (`/lms`) chỉ nói về khóa học. Kỹ năng nằm ở một trang riêng mà người học phải tự tìm đến.
- Vị trí công việc chỉ là một nhãn do HR gán (`employee.job_role_id`). Người học không có trang nào cho một vị trí, không tự chọn được vị trí muốn hướng tới.
- "Sẵn sàng cho vị trí" là một trạng thái tính ra rồi đứng yên: không có bài kiểm tra cuối, không có chứng chỉ, không dẫn tới việc làm nào.
- Tình huống luyện gọi không gắn với bài học. Người học trượt vì thiếu kiến thức nghiệp vụ nhưng bị chấm thấp kỹ năng, và không biết cần đọc bài nào.
- Thời hạn hiệu lực của bằng chứng (120 và 180 ngày) có trong luật tính mức nhưng không hiện cho người học.
- Hệ thống không có khái niệm doanh nghiệp tuyển dụng, việc đang tuyển hay đơn ứng tuyển.
- Chứng chỉ hiện chỉ cấp cho khóa học (`course_certificate_issue` bắt buộc có `course_id` và bản ghi hoàn thành khóa).

## Quyết định đã chốt

1. **Vị trí công việc là đơn vị trung tâm.** Mỗi vị trí chứa lộ trình kỹ năng, các tình huống luyện gọi của vị trí và các việc cụ thể doanh nghiệp đang tuyển cho vị trí đó.
2. **Chuẩn bị trước, ứng tuyển khi có việc.** Người học lấy chứng chỉ vị trí trước; khi có việc đổ về, họ ứng tuyển bằng chứng chỉ đang có.
3. **Chứng minh, không phải hoàn thành.** Học xong khóa không làm kỹ năng được tính là đã chứng minh. Chỉ bằng chứng đã xác thực (luyện gọi, người chấm lại) mới tính cho mức sẵn sàng của vị trí. Từ 07/12/2026, học xong khóa và làm đạt bài tập kỹ năng vẫn nâng mức hiện tại, tối đa mức Cơ bản (xem `docs/design/lop-ky-nang-thiet-ke.md`, bản 07/12/2026). Các kỹ năng chứng minh theo thứ tự bất kỳ; chỉ ca làm thử và chứng chỉ bị khóa đến khi đủ điều kiện.
4. **Một tổ chức do MPT vận hành.** Người học tham gia một tổ chức MP Learning chung. MPT tạo vị trí, kỹ năng, tình huống và việc đang tuyển trong tổ chức đó. Không làm chứng chỉ liên tổ chức.
5. **MPT đăng việc hộ doanh nghiệp.** Doanh nghiệp không có tài khoản. Khi có người ứng tuyển, doanh nghiệp nhận một đường dẫn xem hồ sơ năng lực và bằng chứng.
6. **Phần riêng của doanh nghiệp không chặn ứng tuyển.** Có chứng chỉ vị trí là nộp được. Phần riêng làm trước được và cần xong trước ngày nhận việc.
7. **Chứng chỉ chỉ cấp sau khi có người nghe lại.** AI chấm trước, một người chấm của MPT nghe lại ca làm thử rồi mới cấp.

### Quyết định tạm, chờ xác nhận

Tôi đã chọn các điểm dưới đây để PRD đủ chặt cho kỹ thuật. Mỗi điểm đều đổi được mà không phải viết lại phần còn lại.

| # | Quyết định tạm | Lý do |
| --- | --- | --- |
| A | Chứng chỉ vị trí chỉ gồm kỹ năng dùng được ở mọi doanh nghiệp. Kiến thức riêng (gói cước, sản phẩm, quy trình) nằm ở từng việc. | Một chứng chỉ dùng được cho nhiều việc, đúng với quyết định 2. |
| B | "Phần riêng của doanh nghiệp" là một khóa học hiện có được gắn vào việc. | Dùng lại soạn khóa, bài tập và theo dõi hoàn thành, không thêm loại nội dung mới. |
| C | Chứng chỉ vị trí có hiệu lực 180 ngày, đặt được theo từng vị trí. Hết hạn thì làm lại ca làm thử. | Khớp cửa sổ 180 ngày của nguồn "người chấm lại". |
| D | Ca làm thử gồm 5 cuộc gọi, mỗi cuộc gọi một lần, được thi lại sau 3 ngày. Ba con số đặt được theo từng vị trí. | Theo prototype. |
| E | Một người theo một vị trí tại một thời điểm. Chứng chỉ của vị trí cũ vẫn giữ. | Dùng lại `employee.job_role_id`, không thêm bảng. |
| F | Giữ mục "Luyện gọi AI" và "Kỹ năng của tôi" trên thanh bên ở các giai đoạn đầu. | Tránh đổi điều hướng trước khi biết người học dùng trang vị trí thế nào. |
| G | Người học vào hệ thống theo cách hiện có (MPT tạo hoặc nhập danh sách). Tự đăng ký để sau. | Hiện chỉ có liên kết mời cho khóa học (`INVITE_LINK_RESOURCE_TYPE = 'COURSE'`). |

## Hiện trạng

| Năng lực | Hiện trạng | Ghi chú |
| --- | --- | --- |
| Vị trí công việc | `job_role` (tên, mô tả, ảnh, `salary_min/max`, tệp mô tả công việc) và `job_role_skill` (`target_level` 1–4, `is_core`). Quản trị ở `features/skills/pages/skills-admin.svelte`, `job-role-dialog.svelte`. API `GET/POST/PUT/DELETE /skills/roles` | Thiếu lĩnh vực và cấu hình ca làm thử. |
| Gán vị trí | `employee.job_role_id`, chỉ Admin, L&D, HR đổi được (`assertJobRoleAssigner`) | Người học tự đặt được vị trí mục tiêu của mình (`PUT /skills/roles/me`), cùng cột này. |
| Hồ sơ kỹ năng | `getSkillProfile` trong `apps/api/src/services/skills/profile.ts` trả `rolePaths`, `pathSkills`, `summary`, `history`, `recommendations`, `assignments` | Đã có gần đủ dữ liệu cho tab Lộ trình. Yêu cầu người đó có bản ghi `employee`. |
| Luật tính mức | `packages/utils/src/functions/skill-level.ts`: thứ tự nguồn `REVIEW` > `PRACTICE` > `MANAGER` > `SELF`; cửa sổ 180, 120, 180 ngày; `PRACTICE` lấy trung vị thấp của 5 lần gần nhất; trần theo độ khó Dễ 2, Trung bình 3, Khó 4 | Giữ nguyên. Thêm phần hiển thị ngày hết hiệu lực. |
| Mức sẵn sàng | `packages/utils/src/functions/skill-readiness.ts`: `READY`, `UNVERIFIED`, `NOT_READY`, chỉ xét kỹ năng cốt lõi và nguồn đã xác thực | Là điều kiện mở ca làm thử. |
| Tình huống luyện gọi | `practice_scenario` (độ khó, chân dung khách, tiêu chí chấm), `practice_scenario_skill` | Không gắn với bài học, không phân biệt tình huống luyện và tình huống thi. |
| Cuộc gọi và chấm | `practice_call` (bản ghi lời, điểm AI, ghi âm, `review_score`, `reviewed_by`). `PUT /practice/calls/:callId/review` nhận `skillLevels` và ghi `skill_rating` nguồn `REVIEW` (`services/skills/practice.ts`) | Dùng lại nguyên cho việc nghe lại ca làm thử. |
| Hàng chờ nghe lại | `features/practice/pages/practice-review.svelte`, mục "Cuộc gọi chờ nghe lại" | Thêm nhóm ca làm thử. |
| Chứng chỉ | `course_certificate_issue` (mã, `expires_at`, `status` valid/revoked, thu hồi). `GET /certificate/verify/:code`, trang `(auth)/verify/[code]`, sổ chứng chỉ, `packages/certificates` dựng tệp | Gắn chặt với khóa học. Cần bảng riêng cho chứng chỉ vị trí, dùng chung trang xác minh. |
| Khóa học và kỹ năng | `course_skill` chỉ dùng để gợi ý khóa cho kỹ năng còn thiếu | Giữ vai trò gợi ý. |
| Trang người học | `/lms/skills` (`my-skills.svelte`), `/lms/practice` (`practice-catalog.svelte`), `/lms/certificates`. Điều hướng ở `features/ui/navigation/lms-navigation.ts` | Gộp vào một màn "Kỹ năng" ở `/lms/skills` với hai tab: Tất cả kỹ năng (mặc định; mọi kỹ năng đang hoạt động của hệ thống kèm mức của người dùng) và Vị trí công việc. Trang vị trí ở `/lms/skills/roles/[roleId]`. Phần theo dõi kỹ năng của nhiều người không nằm trong màn này: nó là trang riêng "Bản đồ kỹ năng" (`/lms/skills/team`), chỉ hiện với người có quyền xem báo cáo hoặc đang quản lý nhân viên. |
| Doanh nghiệp, việc đang tuyển, đơn ứng tuyển | Chưa có bảng, route hay giao diện nào | Làm mới ở Giai đoạn 3. |
| Email | `packages/email/src/emails`, job `emails.send` | Dùng cho thư gửi doanh nghiệp và thư báo việc mới. |

## Mục tiêu sản phẩm

- Người học mở trang vị trí và biết ngay còn thiếu gì, việc tiếp theo là gì.
- Thời gian trung vị từ lúc theo vị trí đến lúc có chứng chỉ đo được và giảm dần qua từng đợt.
- Tỷ lệ người theo vị trí lấy được chứng chỉ trong 30 ngày.
- Tỷ lệ hồ sơ gửi đi được doanh nghiệp mở xem, và tỷ lệ được nhận.
- Tỷ lệ AI và người chấm cho cùng mức ở ca làm thử, công bố được cho doanh nghiệp.

## Ngoài phạm vi (v1)

- Tài khoản và màn hình riêng cho doanh nghiệp.
- Chứng chỉ dùng xuyên nhiều tổ chức.
- Trang việc làm công khai cho người chưa đăng nhập.
- Thu phí người học hoặc doanh nghiệp.
- Kết nối hệ thống tuyển dụng bên ngoài, đặt lịch phỏng vấn, nhắn tin giữa ứng viên và doanh nghiệp.
- Vị trí không dùng cuộc gọi làm bằng chứng chính.
- Bằng chứng từ công việc thật (bậc "làm tốt ngoài thực tế").

## Yêu cầu chức năng

Ưu tiên: P1 phải có trong giai đoạn đó, P2 có thể lùi.

### Người học: danh sách vị trí (tab "Vị trí công việc" của `/lms/skills`)

- P1. Thêm mục "Vị trí công việc" vào thanh bên của khu vực học tập.
- P1. Mỗi thẻ vị trí hiện tên, lĩnh vực, khoảng lương, số việc đang tuyển (từ Giai đoạn 3) và số kỹ năng người học đã chứng minh trên tổng số kỹ năng cốt lõi.
- P1. Vị trí đang theo được đánh dấu và đứng đầu. Nhãn theo trạng thái: "Đang theo", "Đã mở ca làm thử", "Đã có chứng chỉ".
- P1. Với vị trí chưa theo, số kỹ năng đã có được tính từ bằng chứng hiện tại của người học, vì kỹ năng dùng chung giữa các vị trí.
- P1. Trạng thái trống: tổ chức chưa có vị trí nào thì hiện hướng dẫn liên hệ quản trị, không hiện lưới rỗng.

### Người học: trang vị trí (`/lms/skills/roles/[roleId]`)

Phần đầu trang hiện tên vị trí, lĩnh vực, lương, tệp mô tả công việc, vòng tiến độ "đã chứng minh N trên M kỹ năng" và dòng "còn lại để có chứng chỉ". Khi đã có chứng chỉ, vòng tiến độ đổi thành thẻ chứng chỉ (mã chứng chỉ, ngày cấp, hiệu lực đến, người chấm).

- P1. Người học tự **đặt mục tiêu**: chọn một vị trí làm "vị trí mục tiêu" trong hộp thoại "Đặt mục tiêu" (mở từ tab Tất cả kỹ năng, từ nút "Đặt làm mục tiêu" trên thẻ vị trí, hoặc từ nút cùng tên trên trang lộ trình của vị trí), đổi hoặc bỏ mục tiêu bất cứ lúc nào. Không cần tổ chức bật. Đổi hay bỏ mục tiêu không xóa bằng chứng nào. Khi chưa đặt mục tiêu, tab Tất cả kỹ năng liệt kê mọi kỹ năng mà không có mức mục tiêu.
- P1. Ba tab, giữ trong URL (`?tab=`): Lộ trình, Luyện gọi, Việc đang tuyển (tab thứ ba xuất hiện từ Giai đoạn 3).

**Tab Lộ trình**

- P1. Thẻ "Việc hôm nay": đúng một hành động, kèm lý do và mức sẽ lên được. Cách chọn ở mục Luật cốt lõi.
- P1. Dãy chặng: mỗi kỹ năng cốt lõi một chặng, rồi "Ca làm thử", rồi "Chứng chỉ sẵn sàng làm việc". Trạng thái của chặng kỹ năng: đã chứng minh, sắp hết hiệu lực (còn từ 14 ngày trở xuống), còn N mức, chưa có bằng chứng.
- P1. Bấm một chặng kỹ năng mở bảng chi tiết: thang bốn mức có đánh dấu mức hiện tại và mức mục tiêu, nguồn của mức, ngày hết hiệu lực, bằng chứng mới nhất (câu trích trong cuộc gọi và trình phát ghi âm), và các bước để lên mức tiếp theo.
- P1. Chế độ "Trước và sau": đặt cuộc gọi đầu tiên cạnh cuộc gọi gần nhất của cùng kỹ năng khi có từ hai cuộc trở lên.
- P1. Danh sách khóa học ghi rõ khóa giúp lên kỹ năng nào, từ mức nào lên mức nào (đọc từ `course_skill`).
- P2. Ước tính "còn khoảng N cuộc gọi" ở phần đầu trang.

**Tab Luyện gọi**

- P1. Liệt kê tình huống luyện của vị trí, gom theo kỹ năng, kỹ năng còn xa mục tiêu nhất đứng đầu.
- P1. Mỗi tình huống hiện độ khó, thời lượng, mức tối đa chứng minh được theo độ khó, và kết quả lần gọi gần nhất.
- P1. "Kiến thức cần có": các bài học gắn với tình huống, kèm trạng thái đã học hay chưa. Không chặn việc gọi.
- P1. Thẻ ca làm thử ở cuối tab, ba trạng thái: chưa mở, đã mở, đã qua (từ Giai đoạn 2).

### Người học: ca làm thử

- P1. Mở khi mức sẵn sàng của người học cho vị trí là `READY` và không có ca nào đang chờ chấm.
- P1. Màn hình bắt đầu nêu luật: số cuộc gọi, không biết trước tình huống, mỗi cuộc gọi một lần, có người nghe lại, thời gian chờ thi lại.
- P1. Hệ thống rút ngẫu nhiên tình huống từ kho tình huống thi của vị trí. Tình huống thi không hiện ở tab Luyện gọi.
- P1. Người học gọi lần lượt từng cuộc. Rời giữa chừng thì quay lại gọi tiếp các cuộc còn lại trong 24 giờ; quá hạn thì ca tính là chưa đạt.
- P1. Gọi xong, ca chuyển sang "chờ nghe lại". Người học thấy điểm AI từng cuộc nhưng chưa có kết quả ca.
- P1. Đạt: chứng chỉ được cấp, người học nhận email và thông báo trong trang. Chưa đạt: hiện kỹ năng nào chưa tới mục tiêu, nhận xét của người chấm và ngày được thi lại.

### Người học: chứng chỉ vị trí

- P1. Mỗi chứng chỉ có mã chứng chỉ, ngày cấp, ngày hết hiệu lực, người chấm ca làm thử. Trạng thái dùng đúng bốn cách gọi trong bảng thuật ngữ: còn hiệu lực, sắp hết hiệu lực, hết hiệu lực, đã thu hồi.
- P1. Hiện trong `/lms/certificates` cùng chứng chỉ khóa học, tải được tệp.
- P1. Trang xác minh công khai `/verify/[code]` nhận cả mã chứng chỉ vị trí: hiện tên người, vị trí, trạng thái, ngày cấp và hết hạn, mức của từng kỹ năng. Không hiện ghi âm.
- P2. Trong 30 ngày trước khi hết hiệu lực, người học được làm lại ca làm thử để gia hạn.

### Người học: việc đang tuyển (tab thứ ba)

- P1. Liệt kê việc đang mở của vị trí: tên việc, doanh nghiệp, nơi làm, lương, số lượng tuyển, hạn nộp, ngày đăng.
- P1. Khối yêu cầu của mỗi việc gồm hai dòng: chứng chỉ vị trí (kèm tình trạng của người học) và phần riêng của doanh nghiệp nếu có (kèm trạng thái khóa học đó).
- P1. Chưa có chứng chỉ: xem được, lưu việc được, không ứng tuyển được. Dải thông báo đầu tab nói còn thiếu gì và dẫn về tab Lộ trình hoặc ca làm thử.
- P1. Có chứng chỉ còn hiệu lực: nút "Ứng tuyển bằng chứng chỉ". Trước khi gửi, người học xem hồ sơ sẽ gửi đi, chọn cuộc gọi nào của ca làm thử được chia sẻ ghi âm và bấm đồng ý chia sẻ.
- P1. Sau khi gửi: thẻ việc hiện "Đã ứng tuyển" và trạng thái đơn. Người học rút đơn được; rút đơn làm đường dẫn của doanh nghiệp hết tác dụng ngay.
- P2. "Báo cho tôi khi có việc mới": bật theo từng vị trí, nhận email khi có việc mới được đăng.

### Quản trị (Admin, L&D)

- P1. Vị trí công việc: thêm trường lĩnh vực; cấu hình ca làm thử (số cuộc gọi, số ngày chờ thi lại, số ngày hiệu lực của chứng chỉ) và kho tình huống thi.
- P1. Hệ thống không cho bật ca làm thử khi kho tình huống thi chưa phủ hết kỹ năng cốt lõi ở độ khó đủ để đạt mức mục tiêu.
- P1. Tình huống luyện gọi: chọn "dùng để luyện" hoặc "dùng để thi", và gắn bài học làm kiến thức cần có.
- P1. Hàng chờ nghe lại ca làm thử: mỗi ca hiện các cuộc gọi, điểm AI, hạn xử lý hai ngày làm việc. Người chấm nghe và chấm mức từng kỹ năng trên từng cuộc gọi bằng màn hình chấm hiện có; khi chấm đủ, hệ thống tính kết quả ca theo luật và người chấm xác nhận.
- P1. Chứng chỉ vị trí xuất hiện trong sổ chứng chỉ, thu hồi và khôi phục được như chứng chỉ khóa học.
- P1. Trang "Việc đang tuyển" trong khu vực quản trị: quản lý doanh nghiệp (tên, logo, người liên hệ, email nhận hồ sơ) và việc đang tuyển (vị trí, doanh nghiệp, mô tả, nơi làm, lương, số lượng, hạn nộp, khóa học riêng nếu có). Trạng thái việc: nháp, đang mở, đã đóng. Việc quá hạn nộp tự đóng.
- P1. Danh sách đơn ứng tuyển theo từng việc, đổi trạng thái đơn (đã gửi, doanh nghiệp đã xem, vào vòng trong, được nhận, không phù hợp), gửi lại đường dẫn cho doanh nghiệp.

### Doanh nghiệp: trang hồ sơ ứng viên (không cần đăng nhập)

- P1. Khi có đơn mới, người liên hệ của doanh nghiệp nhận email kèm đường dẫn riêng cho đơn đó.
- P1. Trang hiện: tên ứng viên, việc ứng tuyển, chứng chỉ (mã, trạng thái, hiệu lực), mức từng kỹ năng kèm nguồn chấm, các cuộc gọi của ca làm thử mà ứng viên cho phép chia sẻ (ghi âm, câu trích, nhận xét của người chấm), tình trạng phần riêng của doanh nghiệp, và thông tin liên hệ của MPT.
- P1. Đường dẫn hết hạn khi việc đóng được 30 ngày, khi ứng viên rút đơn, hoặc khi chứng chỉ bị thu hồi. Trang hết hạn nói rõ lý do, không báo lỗi chung chung.
- P1. Lần mở đầu tiên chuyển đơn sang "doanh nghiệp đã xem".

### Chung

- Mọi chữ trên giao diện dùng khóa dịch, thêm vào cả `vi.json` và `en.json`.
- Bổ sung `docs/mp-thuat-ngu.md` các cách gọi mới: **vị trí công việc**, **lộ trình vị trí**, **ca làm thử**, **chứng chỉ vị trí**, **việc đang tuyển**, **đơn ứng tuyển**, **ứng viên**, **phần riêng của doanh nghiệp**. Tiếp tục dùng "chứng chỉ", không dùng "chứng nhận"; dùng "tình huống" cho kịch bản gọi.
- Không đổi luật tính mức và mức sẵn sàng hiện có.

## Thiết kế kỹ thuật

### Mô hình dữ liệu

Mỗi giai đoạn một migration. Giá trị tính được (mức hiện tại, mức sẵn sàng, số kỹ năng đã chứng minh, trạng thái hết hiệu lực, kết quả ca làm thử trước khi xác nhận) không lưu.

**Giai đoạn 1**

```ts
// job_role: thêm cột
domain: text().notNull().default('')

// practice_scenario_lesson: kiến thức cần có của một tình huống
scenarioId: uuid → practice_scenario.id (cascade)
lessonId:   uuid → lesson.id (cascade)
primaryKey(scenarioId, lessonId)
```

Người học tự đặt vị trí mục tiêu qua `PUT /skills/roles/me`, ghi vào `employee.job_role_id` (cùng cột mà Admin, L&D, HR gán ở màn quản trị; ai ghi sau thì thắng). Quyết định ngày 26/11/2026: luôn cho phép, không có khóa cấu hình theo tổ chức.

**Giai đoạn 2**

```ts
// job_role: thêm cột
trialCallCount:       integer().notNull().default(5)        // 3..8
trialRetakeDays:      integer().notNull().default(3)
certificateValidDays: integer().notNull().default(180)
trialEnabled:         boolean().notNull().default(false)

// practice_scenario: thêm cột
usage: varchar({ length: 10 }).notNull().default('PRACTICE')  // 'PRACTICE' | 'TRIAL'

// job_role_trial_scenario: kho tình huống thi của vị trí
jobRoleId:  uuid → job_role.id (cascade)
scenarioId: uuid → practice_scenario.id (cascade)
primaryKey(jobRoleId, scenarioId)

// job_role_trial: một lần làm ca làm thử
id, organizationId, jobRoleId, profileId
status: 'IN_PROGRESS' | 'SUBMITTED' | 'PASSED' | 'FAILED' | 'EXPIRED'
startedAt, submittedAt
decidedBy: uuid → profile.id, decidedAt, decisionComment: text
// tối đa một ca IN_PROGRESS hoặc SUBMITTED cho mỗi (jobRoleId, profileId): unique index có điều kiện

// job_role_trial_call: tình huống đã rút cho ca, theo thứ tự
trialId:    uuid → job_role_trial.id (cascade)
position:   integer
scenarioId: uuid → practice_scenario.id
callId:     uuid → practice_call.id (null đến khi gọi)
primaryKey(trialId, position)

// job_role_certificate
id, organizationId, jobRoleId, profileId
trialId: uuid → job_role_trial.id (unique)
code: varchar({ length: 20 }) unique
issuedAt, expiresAt
status: 'valid' | 'revoked', revokedAt, revokedBy, revokedReason
fileUrl: text
```

Mã chứng chỉ vị trí sinh cùng bộ sinh mã với chứng chỉ khóa học và kiểm tra trùng trên cả hai bảng, để `/verify/[code]` tra một mã ra đúng một chứng chỉ.

**Giai đoạn 3**

```ts
// employer
id, organizationId, name, logoUrl, website
contactName, contactEmail
status: 'ACTIVE' | 'ARCHIVED'

// job_posting
id, organizationId
employerId: uuid → employer.id
jobRoleId:  uuid → job_role.id
title, description, location
workMode: 'ONSITE' | 'REMOTE' | 'HYBRID'
salaryMin, salaryMax, openings: integer
deadline: date
extraCourseId: uuid → course.id (null khi không có phần riêng)
status: 'DRAFT' | 'OPEN' | 'CLOSED', publishedAt, closedAt
createdBy

// job_posting_save: việc người học đã lưu
jobPostingId, profileId, primaryKey(jobPostingId, profileId)

// job_application
id, organizationId
jobPostingId:  uuid → job_posting.id
profileId:     uuid → profile.id
certificateId: uuid → job_role_certificate.id
status: 'SUBMITTED' | 'VIEWED' | 'SHORTLISTED' | 'HIRED' | 'REJECTED' | 'WITHDRAWN'
consentAt: timestamp          // lúc ứng viên đồng ý chia sẻ
shareTokenHash: text          // SHA-256, không lưu token gốc
firstViewedAt, withdrawnAt, createdAt
unique(jobPostingId, profileId)

// job_application_evidence: cuộc gọi ứng viên cho phép chia sẻ ghi âm
applicationId: uuid → job_application.id (cascade)
callId:        uuid → practice_call.id
primaryKey(applicationId, callId)

// job_role_alert: báo việc mới
jobRoleId, profileId, primaryKey(jobRoleId, profileId)
```

**Giai đoạn 4**

```ts
// exercise_skill: bài tập làm bằng chứng kiến thức
exerciseId: uuid → exercise.id (cascade)
skillId:    uuid → skill.id (cascade)
passPercent: integer   // ngưỡng điểm để tính đạt
primaryKey(exerciseId, skillId)

// skill_rating: thêm nguồn 'EXERCISE' vào check, thêm cột
submissionId: uuid → submission.id (null với các nguồn khác)
```

### Luật cốt lõi

```
Việc hôm nay (role, người học):
  nếu có chứng chỉ còn hiệu lực            → dẫn sang việc đang tuyển
  nếu mức sẵn sàng = READY và ca làm thử bật → mở ca làm thử
  ngược lại:
    S = kỹ năng cốt lõi chưa đạt có (mục tiêu − mức hiện tại) lớn nhất;
        hòa thì ưu tiên kỹ năng chưa có bằng chứng, rồi kỹ năng có bằng chứng sắp hết hiệu lực
    T = tình huống luyện của S có trần độ khó > mức hiện tại, độ khó thấp nhất;
        ưu tiên tình huống đang được giao (practice_assignment)
    trả về T, kèm bài học "kiến thức cần có" chưa học của T nếu có

Rút tình huống cho ca làm thử (role):
  rút ngẫu nhiên trialCallCount tình huống từ job_role_trial_scenario sao cho
  mỗi kỹ năng cốt lõi có ít nhất một tình huống với trần độ khó ≥ mức mục tiêu;
  sắp theo độ khó tăng dần

Kết quả ca làm thử (trial):
  chỉ tính khi mọi cuộc gọi của ca đã ENDED và đã được người chấm nghe lại
  với mỗi kỹ năng cốt lõi S, mục tiêu M:
    L = các mức nguồn REVIEW của S trên những cuộc gọi của ca
    L rỗng hoặc trung vị thấp của L < M  → FAILED
  còn lại → PASSED

Khi người chấm xác nhận PASSED:
  tạo job_role_certificate (expiresAt = hôm nay + certificateValidDays)
  dựng tệp chứng chỉ, gửi email cho người học

Được ứng tuyển (người học, việc):
  việc đang OPEN và chưa quá deadline
  và có job_role_certificate còn hiệu lực cho jobRoleId của việc
  và chưa có đơn cho việc này
```

Mức REVIEW ghi trong ca làm thử là `skill_rating` bình thường, nên sau ca làm thử hồ sơ kỹ năng của người học tự dùng nguồn mạnh nhất mà không cần bước đồng bộ nào.

### API

| Method | Route | Ai gọi | Việc |
| --- | --- | --- | --- |
| GET | `/skills/roles/catalog` | Người học | Danh sách vị trí kèm tiến độ và số việc đang mở |
| GET | `/skills/roles/:jobRoleId/journey` | Người học | Dữ liệu trang vị trí: kỹ năng, bằng chứng, việc hôm nay, ca làm thử, chứng chỉ |
| PUT | `/skills/roles/me` | Người học | Đặt, đổi hoặc bỏ vị trí mục tiêu của chính mình (`jobRoleId` hoặc `null`) |
| GET | `/practice/scenarios?jobRoleId=` | Người học | Tình huống luyện của vị trí kèm kiến thức cần có |
| PUT | `/practice/scenarios/:id` | L&D | Thêm `usage` và `lessonIds` vào payload hiện có |
| PUT | `/skills/roles/:jobRoleId` | L&D | Thêm `domain`, cấu hình ca làm thử, kho tình huống thi |
| POST | `/skills/trials` | Người học | Bắt đầu ca làm thử |
| GET | `/skills/trials/:trialId` | Người học, người chấm | Trạng thái ca và các cuộc gọi |
| POST | `/skills/trials/:trialId/calls` | Người học | Bắt đầu cuộc gọi kế tiếp của ca |
| GET | `/skills/trials/review` | Người chấm | Hàng chờ nghe lại |
| POST | `/skills/trials/:trialId/decision` | Người chấm | Xác nhận kết quả ca |
| GET | `/certificate/verify/:code` | Công khai | Mở rộng để tra cả chứng chỉ vị trí |
| GET/POST/PUT | `/jobs/employers`, `/jobs/postings/manage` | Admin, L&D | Quản lý doanh nghiệp và việc đang tuyển |
| GET | `/jobs/postings?jobRoleId=` | Người học | Việc đang mở của vị trí kèm tình trạng của người học |
| PUT/DELETE | `/jobs/postings/:id/save` | Người học | Lưu, bỏ lưu việc |
| POST | `/jobs/postings/:id/applications` | Người học | Ứng tuyển (kèm danh sách cuộc gọi chia sẻ và đồng ý) |
| DELETE | `/jobs/applications/:id` | Người học | Rút đơn |
| GET | `/jobs/postings/:id/applications` | Admin, L&D | Danh sách đơn |
| PUT | `/jobs/applications/:id/status` | Admin, L&D | Đổi trạng thái đơn |
| PUT/DELETE | `/jobs/alerts/:jobRoleId` | Người học | Bật, tắt báo việc mới |
| GET | `/jobs/shared/:token` | Công khai, giới hạn tần suất | Hồ sơ ứng viên cho doanh nghiệp |
| GET | `/jobs/shared/:token/recordings/:callId` | Công khai, giới hạn tần suất | Ghi âm của cuộc gọi được chia sẻ |

### Phân lớp

Theo đúng thứ tự trong `CLAUDE.md`, đọc `skills/writing-code/SKILL.md` trước khi viết mã.

- Validation: `packages/utils/src/validation/skills/` (lộ trình, ca làm thử) và thư mục mới `packages/utils/src/validation/jobs/`.
- Hàm thuần: `packages/utils/src/functions/` cho luật chọn việc hôm nay, rút tình huống và tính kết quả ca, kèm kiểm thử đơn vị như `skill-level.ts`.
- Queries: `packages/db/src/queries/skills/` và thư mục mới `packages/db/src/queries/jobs/`.
- Services: `apps/api/src/services/skills/journey.ts`, `trial.ts`, `certificate.ts` và thư mục mới `apps/api/src/services/jobs/`.
- Routes: mở rộng `apps/api/src/routes/skills/`, `practice/`, `certificate/`; thêm `apps/api/src/routes/jobs/`.
- Dashboard: trang người học trong `apps/dashboard/src/lib/features/skills/pages/` (`skills-hub.svelte`, `role-journey.svelte`), feature mới `features/jobs/`, route `(app)/lms/skills` và `(app)/lms/skills/roles/[roleId]`, `(app)/org/[slug]/jobs`, và route công khai cho hồ sơ ứng viên.

## Thứ tự triển khai

1. **Giai đoạn 1: Trang vị trí cho người học.** Migration (lĩnh vực, kiến thức cần có). Điều hướng, danh sách vị trí, trang vị trí với tab Lộ trình và Luyện gọi, tự chọn vị trí, hiện ngày hết hiệu lực. Chưa cần dữ liệu mới về người học, nên bật được ngay cho các tổ chức đang dùng.
   - Đã có trong mã (25/11/2026, chưa commit, không có migration): màn "Kỹ năng" gộp ở `/lms/skills` (tab Tất cả kỹ năng và Vị trí công việc; `GET /skills/profile/me` trả mọi kỹ năng đang hoạt động của tổ chức, không chỉ kỹ năng của vị trí và kỹ năng đã được đánh giá), `/lms/skills/roles/[roleId]` với tab Lộ trình và Luyện gọi, API `GET /skills/roles/:jobRoleId/journey`, trạng thái và ngày hết hiệu lực của từng kỹ năng, bằng chứng mới nhất và "Trước và sau". Danh sách vị trí dùng `rolePaths` của `GET /skills/profile/me` nên chưa cần `GET /skills/roles/catalog`. Chặng cuối của dãy là "Sẵn sàng cho vị trí"; hai chặng "Ca làm thử" và "Chứng chỉ" thêm vào ở Giai đoạn 2.
   - Đã có thêm (26/11/2026): người học tự đặt mục tiêu (`PUT /skills/roles/me`, hộp thoại "Đặt mục tiêu").
   - Còn lại của giai đoạn này: trường lĩnh vực của vị trí, "kiến thức cần có" của tình huống (cần migration và màn hình gắn bài học), ước tính số cuộc gọi còn lại, danh sách khóa học ở cuối tab Lộ trình.
2. **Giai đoạn 2: Ca làm thử và chứng chỉ vị trí.** Dựng prototype màn hình ca làm thử và hàng chờ nghe lại trước. Migration, cấu hình ca làm thử, luồng thi, nghe lại, cấp chứng chỉ, trang xác minh, sổ chứng chỉ.
3. **Giai đoạn 3: Việc đang tuyển và ứng tuyển.** Dựng prototype quản trị và trang hồ sơ ứng viên trước. Migration, quản lý doanh nghiệp và việc, tab Việc đang tuyển, ứng tuyển, đường dẫn cho doanh nghiệp, báo việc mới.
4. **Giai đoạn 4: Bằng chứng kiến thức.** Bài tập làm bằng chứng, tối đa mức Cơ bản. Kết quả chấm cuộc gọi tách "nói sai nghiệp vụ" (dẫn về bài học) khỏi "xử lý chưa tốt" (dẫn tới luyện thêm).
5. **Sau v1:** người học tự đăng ký, tài khoản cho doanh nghiệp, gộp điều hướng.

Kiểm tra sau mỗi giai đoạn:

```bash
pnpm --filter @cio/api^... build && pnpm --filter @cio/api build
pnpm --filter @cio/dashboard^... build && pnpm --filter @cio/dashboard build
pnpm --filter @cio/certificates build
pnpm format:check
```

## Tiêu chí nghiệm thu

1. Người học thấy mục "Vị trí công việc" và mở được trang của vị trí đang theo với đúng số kỹ năng đã chứng minh như trang "Kỹ năng của tôi".
2. Học xong một khóa gắn với kỹ năng không làm chặng kỹ năng đó chuyển sang "đã chứng minh".
3. Kỹ năng có bằng chứng còn từ 14 ngày trở xuống hiện "sắp hết hiệu lực" kèm ngày.
4. Tình huống có bài học gắn kèm hiện "kiến thức cần có" với đúng trạng thái đã học, và vẫn gọi được khi chưa học.
5. Ca làm thử không mở khi mức sẵn sàng khác `READY`, và không bật được khi kho tình huống thi chưa phủ đủ kỹ năng cốt lõi.
6. Tình huống thi không xuất hiện ở tab Luyện gọi hay trang Luyện gọi AI.
7. Không chứng chỉ vị trí nào được tạo khi chưa có người chấm xác nhận.
8. Ca có một kỹ năng cốt lõi dưới mục tiêu theo mức người chấm thì chưa đạt, và người học không bắt đầu được ca mới trước số ngày chờ.
9. `/verify/[code]` trả đúng chứng chỉ cho cả mã chứng chỉ khóa học và mã chứng chỉ vị trí; chứng chỉ bị thu hồi hiện "đã thu hồi".
10. Người chưa có chứng chỉ còn hiệu lực không gửi được đơn, kể cả khi gọi thẳng API.
11. Doanh nghiệp mở đường dẫn thấy đúng những cuộc gọi ứng viên đã cho phép và không thấy cuộc gọi nào khác.
12. Rút đơn, thu hồi chứng chỉ hoặc việc đóng quá 30 ngày làm đường dẫn hết tác dụng.
13. Mọi chữ dùng khóa dịch, có ở cả `vi.json` và `en.json`.
14. Không hồi quy: trang Kỹ năng của tôi, Luyện gọi AI, kỹ năng của nhóm, giao luyện tập, chứng chỉ khóa học và sổ chứng chỉ hoạt động như trước.

## Rủi ro và cách giảm

| Rủi ro | Cách giảm |
| --- | --- |
| Doanh nghiệp không tin điểm do AI chấm | Chứng chỉ chỉ cấp sau khi người nghe lại. Trang hồ sơ ghi rõ nguồn của từng mức. Theo dõi và công bố tỷ lệ AI và người chấm cho cùng mức. |
| Người chấm trở thành nút cổ chai | Hạn xử lý hai ngày làm việc hiện trên hàng chờ. Người học thấy ca đang chờ. Đo thời gian chờ từ đợt đầu để quyết định có cần thêm người chấm. |
| Tình huống thi bị lộ | Tình huống thi tách khỏi tình huống luyện, rút ngẫu nhiên từ kho. Khuyến nghị kho lớn ít nhất gấp đôi số cuộc gọi của ca. |
| Ghi âm giọng nói là dữ liệu cá nhân, được gửi ra ngoài tổ chức | Ứng viên chọn từng cuộc gọi và bấm đồng ý cho từng đơn. Rút đơn là hết quyền xem. Chỉ lưu bản băm của token. Giới hạn tần suất và ghi lại lượt mở. Cần pháp chế rà theo Nghị định 13/2023 trước Giai đoạn 3. |
| Ghi âm bị xóa theo chính sách lưu trữ khi chứng chỉ còn hiệu lực | Job dọn ghi âm (`apps/jobs/src/processors/practice/recording.ts`) bỏ qua cuộc gọi thuộc ca làm thử đã đạt cho đến khi chứng chỉ hết hiệu lực hoặc bị thu hồi. |
| Có chứng chỉ nhưng không có việc | Hiện số việc đang tuyển ngay trên thẻ vị trí để người học chọn có căn cứ. Chỉ mở vị trí khi MPT đã có doanh nghiệp cam kết tuyển. |
| Hồ sơ kỹ năng hiện yêu cầu bản ghi `employee` | Người học trong tổ chức do MPT vận hành vẫn được tạo như nhân viên ở v1. Xem lại khi làm tự đăng ký. |
| Chữ "nhân viên" trên giao diện không hợp với người đang tìm việc | Xem câu hỏi mở số 2. |

## Câu hỏi mở

1. Người học vào tổ chức do MPT vận hành bằng cách nào khi số lượng lớn: MPT nhập danh sách như hiện nay, hay cần liên kết tự đăng ký ngay từ đầu?
2. Trong tổ chức này, giao diện gọi người học là "nhân viên" như hiện tại hay "ứng viên"? Nếu đổi, cần một cách đặt nhãn theo tổ chức.
3. Ai là người chấm ca làm thử: người của MPT, hay người của doanh nghiệp được mời vào chấm?
4. Doanh nghiệp có được đặt mức cao hơn chứng chỉ cho một việc cụ thể không (ví dụ yêu cầu Xuất sắc ở một kỹ năng)?
5. Có giới hạn số lần thi lại ca làm thử không?
6. Sau khi ứng viên được nhận, có ghi nhận kết quả làm việc thật để đối chiếu với chứng chỉ không? Đây là dữ liệu duy nhất chứng minh chứng chỉ có giá trị dự báo.
