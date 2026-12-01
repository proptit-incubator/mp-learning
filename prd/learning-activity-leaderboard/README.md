# Hoạt động học tập và Bảng vàng thành tích học tập

## Trạng thái

- Đã có: mục *Hoạt động học tập* trên trang Tổng quan của học viên (`/lms`): chuỗi ngày học (ngọn lửa), số ngày đã học, số ngày đã tham gia, bản đồ hoạt động 12 tháng; thẻ *Bảng vàng* (5 người dẫn đầu tuần này và hạng của chính mình); trang `/lms/leaderboard` với ba giai đoạn *Tuần này / Tháng này / Tất cả*. Bảng vàng cũng hiện trong MP Office: thẻ và bảng trượt ở trang 2D, Góc vinh danh (hai bảng vàng và bục ba bậc) trong văn phòng 3D. Trang MP Office 2D không hiện chuỗi ngày học và hoạt động học tập; văn phòng 3D vẫn có bảng *Hoạt động học tập* ở bàn.
- Không có migration mới. Mọi con số được tổng hợp từ dữ liệu học tập đã có, tại thời điểm xem.
- API: `GET /learning/activity`, `GET /learning/leaderboard?period=week|month|all&limit=1..50&departmentId=`, `GET /learning/leaderboard/departments?period=week|month|all`.
- Trên trang Tổng quan, mục *Hoạt động học tập* nằm đầu trang để học viên thấy ngay chuỗi ngày học và bản đồ hoạt động.

## Hoạt động học tập

Một hoạt động học tập là một trong các việc sau, trong các khóa học và tình huống luyện tập của tổ chức đang chọn:

| Hoạt động | Nguồn | Thời điểm |
| --- | --- | --- |
| Hoàn thành bài học | `lesson_completion` (`is_complete`) | `updated_at` |
| Nộp bài tập | `submission` (người nộp qua `groupmember`) | `created_at` |
| Kết thúc cuộc gọi luyện tập | `practice_call` (`ENDED`) | `ended_at` |
| Xem video bài học | `lesson_video_progress` (đã xem trên 0 giây) | `updated_at` |
| Trả lời câu hỏi trong video | `lesson_video_question_response` | `updated_at` |

- **Ngày** tính theo giờ Việt Nam (`Asia/Ho_Chi_Minh`), giống MP Office.
- **Số ngày đã học**: số ngày khác nhau có ít nhất một hoạt động, tính từ trước tới nay.
- **Chuỗi ngày học**: dùng cùng quy tắc với MP Office (`officeStreak`). Thứ Bảy và Chủ Nhật được bảo vệ: nghỉ không mất chuỗi, học vẫn được tính. Chuỗi chưa nối hôm nay vẫn giữ cho tới khi bỏ lỡ một ngày làm việc. Ngọn lửa sáng khi hôm nay đã có hoạt động.
- MP Office dùng chung nguồn này: chuỗi trên HUD văn phòng, MP Buddy và trang Tổng quan đều tính từ cùng các hoạt động học tập, nên luôn khớp nhau.
- **Đã tham gia**: số ngày tính cả hai đầu, từ ngày vào tổ chức tới hôm nay, tối thiểu 1. Ngày vào là ngày sớm nhất giữa lúc trở thành thành viên tổ chức, lúc kích hoạt tài khoản nhân viên và ngày có hoạt động học tập đầu tiên. Không dùng ngày vào công ty (`employee.start_date`) vì đó là ngày làm việc, không phải ngày có mặt trên hệ thống.
- **Bản đồ hoạt động**: 52 tuần gần nhất, mỗi cột một tuần (thứ Hai tới Chủ Nhật). Màu đậm dần theo số hoạt động so với ngày nhiều nhất, 5 mức.

## Bảng vàng: xếp hạng theo EXP

Bảng vàng không có đơn vị điểm riêng. Hệ thống chỉ có hai đơn vị là **EXP** và **Coin** của MP Office; Bảng vàng xếp hạng theo **EXP nhận được trong giai đoạn**, đọc thẳng từ sổ cái `office_xp_event`, nên con số trên Bảng vàng luôn khớp với EXP trên HUD văn phòng.

- Cách nhận EXP là luật thưởng của MP Office (`OFFICE_DEFAULT_REWARD_RULES` trong `packages/utils/src/functions/office-rewards.ts`); trang Bảng vàng hiển thị trực tiếp từ đây: hoàn thành bài học, kết thúc cuộc gọi luyện tập có điểm chấm (có giới hạn mỗi ngày), đạt ở lần chấm đầu, đạt tình huống Khó, nhiệm vụ ngày, cả kế hoạch ngày. Coin đi kèm mỗi lần nhận EXP theo tỷ lệ chung; Coin không dùng để xếp hạng.
- Mỗi dòng hiện tổng EXP và số bài học, cuộc gọi luyện tập, nhiệm vụ ngày đã mang về EXP trong giai đoạn.
- **Giai đoạn** theo ngày nghiệp vụ Việt Nam của sổ cái (`business_day`): *Tuần này* từ thứ Hai, *Tháng này* từ ngày 1, *Tất cả* không giới hạn.
- **Xếp hạng**: EXP cao hơn xếp trên; bằng EXP thì ai đạt mức đó sớm hơn (lần nhận EXP cuối sớm hơn), rồi theo tên. Hạng không trùng nhau.
- **Ai có mặt**: thành viên đang hoạt động của tổ chức có hồ sơ nhân viên ở trạng thái *ACTIVE* và có EXP trong giai đoạn. Người gọi luôn nhận hạng của chính mình, kể cả khi ngoài nhóm đầu.
- EXP chỉ được cấp khi tổ chức bật MP Office và chỉ cho việc học sau lúc bật, nên tổ chức chưa bật MP Office có Bảng vàng trống.
- Chuỗi ngày học trên mỗi dòng là chuỗi hiện tại, tính từ hoạt động 120 ngày gần nhất.

## Xếp hạng phòng ban

- Trang Bảng vàng có hai kiểu xem: *Cá nhân* (lọc được theo phòng ban; khi lọc, hạng tính trong phòng ban đó) và *Phòng ban*.
- Mỗi phòng ban có ít nhất một nhân viên đang làm việc đều có mặt, kể cả khi chưa có EXP. EXP phòng ban là tổng EXP của nhân viên trong phòng ở giai đoạn đang xem.
- Xếp hạng: tổng EXP cao hơn xếp trên; bằng EXP thì phòng có nhiều người có EXP hơn, rồi theo tên.
- Mỗi dòng hiện số người có EXP trên tổng số nhân viên của phòng và người dẫn đầu phòng. Nhân viên chưa có phòng ban không được tính vào xếp hạng phòng ban.

## Quyền riêng tư

- Bảng vàng chỉ hiện họ tên, ảnh đại diện, phòng ban, EXP, số bài học / cuộc gọi / nhiệm vụ đã mang về EXP và chuỗi ngày học. Không có Coin, email, mã nhân viên, điểm bài làm hay nội dung cuộc gọi.
- Chỉ người trong cùng tổ chức mới xem được. Mọi truy vấn lọc theo tổ chức của người gọi; hoạt động ở tổ chức khác không được tính.
- Bản đồ hoạt động, số ngày đã học và ngày tham gia chỉ trả về cho chính người đó.

## Hiệu năng

- `/learning/activity`: hai truy vấn tổng hợp cho một người.
- `/learning/leaderboard`: một truy vấn tổng hợp EXP trên sổ cái cho cả tổ chức, một truy vấn lấy ngày học gần đây cho những người được hiển thị; chuỗi tính trong bộ nhớ.
