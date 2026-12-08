# MP Office

## Trạng thái

- Đã có: văn phòng 3D chung nhiều người chơi và trang 2D; EXP, level, hạng và Coin lấy từ việc học thật; shop, kho đồ và trang trí bàn; nhiệm vụ ngày cá nhân hóa kèm thưởng hoàn thành; chuỗi ngày học; MP Buddy (lời nhắc theo tình trạng trong ngày, góp ý từ cuộc gọi luyện tập gần nhất, nút dẫn tới việc cụ thể); chat, biểu cảm và cờ caro; màn hình vận hành cho admin; ôn tập nhanh lặp lại cách quãng; Hồ sơ năng lực (Skill Passport) với cây kỹ năng, mức sẵn sàng cho vị trí và vật phẩm kỹ năng.
- Mặc định **tắt**. Admin bật ở *Cài đặt → Tùy chỉnh LMS → MP Office*.
- Cố ý chưa làm vì chi phí cao hoặc thiếu dữ liệu nền: MP Buddy dạng chat AI, thành tích, league tuần, mùa, pet, avatar tùy biến, Boss Challenge, nhiệm vụ đội nhóm, email nhắc chuỗi ngày học, đổi nhiệm vụ tự chọn.

## Đưa vào sử dụng

1. Chạy các migration MP Office, từ `0058_mp_office` tới `0065_mp_office_skill_passport` (`pnpm --filter @cio/db db:migrate`).
2. Deploy cả `@cio/api`, `@cio/dashboard` và `@cio/jobs-worker`. Worker bắt buộc phải chạy vì EXP và Coin được cấp qua hàng đợi `office`, có quét lại định kỳ.
3. Chỉ chạy **một** tiến trình API, hoặc dùng sticky session theo tổ chức. Trạng thái online, chat và caro đang nằm trong bộ nhớ (xem phần Giới hạn).
4. Proxy phải cho phép nâng cấp WebSocket tại `/office/live`. Origin của dashboard phải nằm trong danh sách origin tin cậy.
5. Admin bật MP Office. Từ thời điểm này việc học mới được tính, không cấp hồi tố.
6. Theo dõi ở *Tùy chỉnh LMS → MP Office*: số liệu 30 ngày, hàng đợi thưởng, sự kiện lỗi (có nút xử lý lại an toàn) và đối soát số dư với sổ cái.
7. Không chạy `db:seed:office-demo` trên dữ liệu thật.

## Ôn tập nhanh mỗi ngày

- Mỗi ngày tối đa 3 câu hỏi rút từ bài tập người học đã từng nộp. Chỉ dùng câu tự chấm được: một đáp án, nhiều đáp án và đúng/sai (đáp án đúng lấy từ `option.is_correct`). Câu hỏi của ngày được chốt lần đầu mở (`office_review_session`).
- Lặp lại cách quãng theo hộp Leitner (`office_review_card`, `functions/office-review.ts`): đúng thì lên một hộp, câu quay lại sau 1, 2, 4, 7, 14 rồi 30 ngày; sai thì về hộp đầu và hỏi lại ngày mai. Câu đến hạn được hỏi trước (quá hạn lâu và hộp thấp trước), chỗ còn lại lấy câu mới theo thứ tự đổi mỗi ngày.
- Đáp án đúng chỉ được gửi về sau khi đã trả lời; mỗi câu trả lời một lần (khóa phiên khi chấm). Trả lời câu cuối thì ghi sự kiện `learning.review.completed` trong cùng transaction để worker trả `REVIEW_COMPLETED`.
- **Câu hỏi do AI soạn từ bài học** (`office_review_ai_set`, `services/office/review-ai.ts`): bài học không có quiz cũng được ôn. Khi một người mở ôn tập mà còn ít câu chưa ôn, API chạy nền (không bắt người học chờ) để AI soạn 3 câu trắc nghiệm 4 lựa chọn cho tối đa 2 bài người đó đã hoàn thành, từ nội dung bài (`lesson_language.content`, nếu không có thì `lesson.note`). Mỗi bài chỉ soạn **một lần cho cả tổ chức** và dùng ngay, không qua duyệt. Bài dưới 200 ký tự được đánh dấu EMPTY và không gọi AI; lỗi được đánh dấu FAILED và thử lại sau 1 ngày; không có model AI cấu hình thì bỏ qua. Model là `adminAssistantModel` trong chính sách AI của tổ chức. Câu AI hiện nhãn "AI soạn từ bài …".
- Khóa của thẻ ôn là chuỗi: `q:<question id>` cho câu bài tập, `ai:<set id>:<n>` cho câu AI (migration 0062 chuyển dữ liệu cũ sang dạng này).
- Giao diện: thẻ **Ôn tập nhanh** ở đầu bảng Hôm nay (cả 3D và 2D) mở hộp ôn từng câu, chấm ngay, đánh dấu đáp án đúng, rồi tổng kết và thưởng. Nút Hôm nay trên dock tính cả lượt ôn chưa làm. Bài tập cũ gắn khóa học qua bài học (`exercise.lesson_id`) vẫn được tính.

## Bảng tin và lời khen

- Tab **Bảng tin** trong bảng Đồng nghiệp (3D và 2D) hiện hoạt động học của tổ chức trong 7 ngày: hoàn thành khóa, đạt cuộc gọi luyện tập, xong kế hoạch ngày, lên cấp. Không hiện từng bài học lẻ để bảng tin có ý nghĩa. Nguồn là sổ EXP và giao dịch lên cấp có sẵn, chỉ của thành viên đang hoạt động.
- **Lời khen** (`office_kudos`): 4 loại 👏 🔥 ❤️ ⭐, mỗi người một lời khen cho mỗi hoạt động (gửi lại thì đổi loại, bấm lại thì rút), không tự khen mình. Lời khen không cộng EXP hay Coin, đúng spec. Người nhận thấy số lời khen chưa xem trên nút Đồng nghiệp; mở bảng tin thì đánh dấu đã xem.
- **Quyền riêng tư**: mỗi người có công tắc "Hiện hoạt động học của tôi trên bảng tin" (`office_profile.share_activity`); tắt thì hoạt động của họ không hiện với ai.

## Nhiệm vụ ngày và MP Buddy

- Lần mở đầu tiên trong ngày (theo giờ Việt Nam), hệ thống chốt tối đa 3 nhiệm vụ cho ngày đó. Thứ tự ưu tiên theo spec §12.3: bài luyện được giao, luyện kỹ năng còn thiếu so với vị trí công việc (dùng gợi ý của Practice Home), **gọi lại** tình huống của cuộc gọi chưa đạt trong 3 ngày gần nhất (`RETRY_CALL`), **làm mới** kỹ năng đã xác minh nhưng bằng chứng sắp hết hiệu lực (`REFRESH_SKILL`, chọn kịch bản đủ khó để chấm lại đúng mức mục tiêu), bài tiếp theo chưa khóa của khóa học được giao hoặc sắp đến hạn, cuối cùng là một cuộc gọi luyện tập bất kỳ. Kế hoạch vẫn trộn ít nhất một bài học nếu có.
- Nhiệm vụ được đánh dấu xong khi worker xử lý chính sự kiện học thật tương ứng. Mỗi nhiệm vụ thưởng thêm 20 EXP, xong cả kế hoạch thưởng thêm 30 EXP. Coin tính theo tỷ lệ chung. Thưởng có khóa duy nhất nên không bao giờ trả hai lần. Cuộc gọi vượt giới hạn luyện tập trong ngày không được EXP của cuộc gọi nhưng vẫn hoàn thành nhiệm vụ và nhận thưởng nhiệm vụ. Bài học đã được thưởng trước đó (ví dụ bỏ tích rồi tích lại) không được chọn làm nhiệm vụ, vì làm lại không sinh sự kiện mới.
- Chuỗi ngày học tính theo những ngày có EXP. Thứ Bảy và Chủ Nhật được bảo vệ: nghỉ không mất chuỗi, học vẫn được tính.
- **Bảo vệ chuỗi** (`office_streak_protection`, `services/office/streak.ts`): mỗi tháng có 2 lượt miễn phí, tự dùng khi lỡ một ngày làm việc. Ngày được bảo vệ tính như ngày nghỉ: không đứt chuỗi, không cộng thêm ngày. Có thể mua thêm bằng Coin (100 Coin/lượt, giữ tối đa 2, giao dịch `STREAK_FREEZE` trong sổ Coin, gửi lại cùng yêu cầu không trừ tiền hai lần); lượt mua chỉ dùng khi đã hết lượt miễn phí của tháng.
  - Chỉ xét khoảng nghỉ gần nhất (từ lần học cuối đến hôm qua). Nếu khoảng nghỉ dài hơn số lượt đang có thì chuỗi đứt và **không tốn lượt nào**; các lần đứt chuỗi cũ không bao giờ được vá lại.
  - Lượt được dùng khi người học mở văn phòng hoặc trang hoạt động học tập (có khóa hồ sơ nên không dùng trùng); bảng Hôm nay, bảng hoạt động trên tường và bảng xếp hạng đều tính chuỗi với các ngày được bảo vệ, nên luôn hiện cùng một con số.
  - Bảng Hôm nay hiện số lượt miễn phí còn lại trong tháng, số lượt đã mua, nút mua, và thông báo "Chuỗi của bạn đã được bảo vệ ngày …" trong 3 ngày sau khi dùng.
- MP Buddy là coach dựa trên dữ liệu, không phải chatbot. Buddy nói theo tình trạng trong ngày và trích góp ý đầu tiên của bộ chấm từ cuộc gọi luyện tập trong 14 ngày gần nhất, kèm nút xem lại hoặc luyện lại.

## Hồ sơ năng lực (Skill Passport)

- **Kệ cúp** ở bàn (3D và 2D) mở bảng Hồ sơ năng lực (`components/office-passport.svelte`, `GET /office/passport`, `services/office/passport.ts`). Mọi số liệu lấy từ hệ thống kỹ năng có sẵn (`getSkillProfile`, `skill-journey`, `skill-readiness`); không có điểm kỹ năng ảo.
- **Mức sẵn sàng cho vị trí**: vị trí hiện tại và tối đa hai vị trí gần nhất, số kỹ năng cốt lõi đã xác minh, trạng thái Sẵn sàng / Đạt, chưa xác minh / Đang phát triển, nút mở lộ trình vị trí ở LMS.
- **Cây kỹ năng**: mỗi nút là một skill ID thật (kỹ năng của vị trí, kỹ năng mà lộ trình onboarding đặt mục tiêu, và kỹ năng khác đã có đánh giá), nhóm theo danh mục. Mỗi nút có mức hiện tại, mức mục tiêu, trạng thái (đã xác minh, sắp hết hiệu lực, chưa xác minh, chưa đạt, chưa đánh giá), nguồn đánh giá, ngày bằng chứng gần nhất, ngày hết hiệu lực theo cửa sổ của nguồn, và việc nên làm tiếp (kịch bản luyện gọi hoặc khóa học). Hệ thống chưa có điều kiện tiên quyết giữa các kỹ năng nên cây không vẽ quan hệ đó.
- **Tách khỏi Office Level**: bảng ghi rõ cấp văn phòng đến từ hoạt động học, còn mức kỹ năng chỉ đến từ đánh giá. EXP hay nhiệm vụ không bao giờ nâng kỹ năng.
- **Vật phẩm kỹ năng** (`functions/office-skill-items.ts`, bảng `office_skill_award`): 6 món độ hiếm "Kỹ năng", không bán, không tặng theo cấp: Tai nghe vàng, Pha lê đồng cảm, La bàn khai thác, Cúp thuyết phục, Quả cầu tri thức, Khiên chất lượng. Món của mỗi kỹ năng chọn theo icon của kỹ năng (admin đặt icon khi tạo kỹ năng), không đọc tên hay ID cố định của MPT.
  - Điều kiện: nguồn đã xác minh (AI chấm luyện gọi hoặc người chấm cuộc gọi) đang đánh giá kỹ năng từ mức 3 trở lên. Tự đánh giá và quản lý đánh giá không tính.
  - Mỗi kỹ năng nhận đúng một lần (khóa `(org, profile, skill)`); hai kỹ năng cùng món thì chỉ có một món trong kho. Món đã nhận **không bị thu hồi** khi bằng chứng hết hạn hay mức giảm.
  - Được cấp khi người học mở Hồ sơ năng lực, trong một transaction, ghi `office_inventory.acquired_via = 'SKILL_REWARD'`; bảng báo món vừa nhận và tải lại kho đồ.
  - Cửa hàng hiện các món này với nhãn "Nhận khi một kỹ năng đạt Thành thạo đã xác minh"; không mua được.
- **Chứng chỉ**: 6 chứng chỉ gần nhất và tổng số, cùng điều kiện với trang Chứng chỉ của LMS (chưa bị thu hồi, khóa cho phép tải).

## MP Office là gì

MP Learning có hai chế độ giao diện cho học viên, dùng chung một nguồn dữ liệu:

| Chế độ | Route | Mô tả |
| --- | --- | --- |
| MP Office 3D | `/office` | Trải nghiệm toàn màn hình, không nằm trong khung LMS. Văn phòng doanh nghiệp mở, đi lại ở góc nhìn thứ nhất (mặc định) hoặc thứ ba. |
| LMS 2D | `/lms/...` | Giao diện LMS hiện có. Trang `/lms/office` hiển thị cùng cấp độ, Coin, kho đồ và bố cục bàn ở dạng 2D. |

Chuyển chế độ: nút **LMS 2D** trong văn phòng, nút **Vào văn phòng 3D** ở trang Tổng quan và `/lms/office`. Lựa chọn được lưu ở `office_profile.view_mode`; người chọn 3D được đưa vào `/office` một lần mỗi phiên trình duyệt khi mở trang Tổng quan. Không chế độ nào có thêm hay bớt EXP, Coin, vật phẩm.

Vòng lặp đã chạy thật: hoàn thành bài học hoặc cuộc gọi Practice → backend ghi sự kiện → worker cấp EXP và Coin → HUD cập nhật → mua vật phẩm → đặt lên bàn → lưu → tải lại vẫn còn.

## Quyết định thiết kế

Những quyết định dưới đây do agent tự chọn trong lúc triển khai, **chưa được chủ sản phẩm duyệt**.

| Quyết định | Lý do |
| --- | --- |
| Three.js thuần, không dùng Threlte | Toàn bộ mô hình dựng bằng code; một lớp điều khiển cảnh (`OfficeScene`) đơn giản hơn lớp khai báo và bớt một dependency. Three nằm trong chunk riêng, chỉ tải ở `/office`. |
| Mô hình procedural, không dùng asset ngoài | Không có rủi ro giấy phép, không tải gì từ bên thứ ba, dung lượng rất nhỏ. Đổi lại độ chi tiết thấp hơn GLB do họa sĩ dựng. `office_item.asset_key` và `asset_license` đã sẵn để thay bằng GLB sau. |
| Kéo để nhìn thay vì khóa con trỏ | Không chiếm chuột của nhân viên đang mở CRM/softphone, dùng được trên trackpad và cảm ứng. |
| Đồng nghiệp là nhân viên thật của tổ chức | Mọi người ở chung một văn phòng và thấy cùng một sơ đồ chỗ ngồi, để xem và ganh đua cách trang trí bàn. Chỉ lộ tên, cấp, hạng và vật trang trí; không có trạng thái online. |
| Catalog lưu trong DB, seed từ code | Giá và điều kiện luôn đọc ở server; admin sửa được về sau mà không bị seed ghi đè. |
| Luật thưởng nằm trong code (version 1) | Mỗi dòng sổ cái ghi `rule_version`. Màn hình admin chỉnh luật để Phase 2. |
| Hotspot chỉ gắn cho chỗ đã có trang thật | Màn hình, tai nghe, bảng ghim, kệ sách, kệ cúp, MP Buddy, ngăn kéo. Lịch, cốc cà phê, chậu cây hiện là vật trang trí cố định. |

### Khác với `prd/gamification`

PRD gamification mô tả XP/streak/badge/leaderboard dạng 2D và chưa được triển khai. MP Office kế thừa các nguyên tắc: tắt mặc định, không backfill trước lúc bật, điểm chỉ đến từ học thật, sổ cái có khóa duy nhất, cấp thưởng bằng job nền. Khác biệt:

- Tổng EXP, cấp và số dư Coin được **lưu** trong `office_profile` (cập nhật cùng transaction với sổ cái) thay vì tính lại mỗi lần đọc. `sumOfficeLedgers` dùng để đối soát.
- Bảng dùng tiền tố `office_`, không dùng `learner_xp_event`.
- Streak, badge, leaderboard, email nhắc chưa làm.
- EXP bài học vẫn 20; chưa có ngưỡng 80% video riêng vì bài `video_watch` chỉ được đánh dấu hoàn thành khi đủ ngưỡng xem của chính nó.

## Kiến trúc

```
Dashboard (SvelteKit)                API (Hono)                    Jobs (BullMQ)
/office      3D toàn màn hình        /office/overview              queue "office"
/lms/office  2D trong LMS      ───►  /office/shop[/purchases]       process-events
features/office/                     /office/workspace              (+ quét mỗi 60 giây)
  scene/   Three.js                  /office/preferences                 │
  store/   editor, session           /office/settings (admin)            ▼
  api/     OfficeApi                         │                 packages/core/services/office
                                             ▼                   events.ts   ghi outbox
                                   apps/api/services/office      rewards.ts  cấp thưởng
                                             │                   catalog.ts  seed catalog
                                             ▼
                              packages/db/queries/office  →  PostgreSQL
```

Logic thuần dùng chung client/server nằm ở `packages/utils/src/functions/`:

- `office-level.ts`: đường cong cấp `round(100·L^1.25 / 10)·10`, 30 cấp, hạng và số ô trang trí.
- `office-rewards.ts`: luật thưởng, khóa award, ngày nghiệp vụ `Asia/Ho_Chi_Minh`.
- `office-workspace.ts`: template, lưới, va chạm, ô dành riêng, `validateOfficeLayout`.

### Luồng cấp thưởng

1. `storeLessonCompletion` (`packages/core/src/services/lesson/lesson.ts`) và `saveCallGrade` (`apps/api/src/services/practice/call.ts`) ghi nghiệp vụ nguồn trong một transaction và, nếu MP Office đang bật, chèn một dòng `office_event_outbox` trong **savepoint**. Lỗi ghi outbox không làm rollback việc học.
2. Sau commit, API gọi `enqueueOfficeEventProcessing`. Nếu Redis lỗi, worker vẫn quét mỗi 60 giây.
3. `processOfficeEvent` khóa dòng outbox (`FOR UPDATE SKIP LOCKED`), kiểm tra lại nguồn, rồi trong cùng transaction: chèn `office_xp_event`, `office_coin_transaction`, cấp Coin lên cấp, cấp vật phẩm theo cấp, cập nhật `office_profile`.
4. Lỗi được đếm; sau 5 lần sự kiện chuyển `FAILED` để vận hành xử lý lại.

Chống trùng ba lớp:

| Khóa | Bảng | Ý nghĩa |
| --- | --- | --- |
| `dedupe_key` | `office_event_outbox` | Một sự kiện học chỉ ghi một lần (hoàn thành lại bài, chấm lại cuộc gọi không sinh sự kiện mới). |
| `(org, profile, award_key)` | `office_xp_event` | Một luật cho một nguồn chỉ trả một lần, kể cả khi sự kiện bị xử lý lại. |
| `(org, profile, idempotency_key)` | `office_coin_transaction`, `office_purchase` | Coin từ EXP, Coin lên cấp và giao dịch mua không lặp. |

Lý do bỏ qua một sự kiện (`SKIPPED`): `OFFICE_DISABLED`, `BEFORE_ENABLED`, `SOURCE_MISSING`, `SOURCE_MISMATCH`, `SOURCE_NOT_GRADED`, `DAILY_CAP`, `UNKNOWN_EVENT`.

### Luật thưởng (version 3)

| Luật | EXP | Điều kiện |
| --- | ---: | --- |
| `LESSON_COMPLETED` | 20 | Mỗi bài một lần; bài được ghi nhận lần đầu sau `enabledAt`. |
| `EXERCISE_PASSED` | 30 | Lần đầu bài tập/quiz được tính là hoàn thành theo chính sách của nó (`submitted` hoặc `passed` với ngưỡng đạt). Khi trả thưởng, bài vẫn phải đang hoàn thành. |
| `EXERCISE_HIGH_SCORE` | 10 | Cộng thêm nếu điểm chấm cao nhất lúc trả thưởng từ 90%. Chỉ xét một lần cùng với lần đạt. |
| `PRACTICE_COMPLETED` | 40 | Cuộc gọi đã kết thúc và có điểm AI; tối đa 3 cuộc mỗi ngày. |
| `PRACTICE_PASSED` | 20 | Cuộc gọi đạt ở lần chấm đầu tiên. |
| `PRACTICE_HARD_PASSED` | 40 | Đạt trên kịch bản độ khó HARD. |
| `LIVE_ATTENDED` | 50 | Giảng viên điểm danh có mặt ở buổi học trực tiếp; mỗi buổi một lần. |
| `COURSE_COMPLETED` | 300 | Lần đầu hoàn thành một khóa (có bản ghi `course_completion_record`); các chu kỳ tái chứng nhận sau không thưởng lại. |
| `MISSION_COMPLETED` | 20 | Mỗi nhiệm vụ ngày. |
| `DAILY_PLAN_COMPLETED` | 30 | Xong cả kế hoạch ngày. |
| `REVIEW_COMPLETED` | 10 | Trả lời hết các câu ôn tập nhanh của ngày (đúng hay sai đều được); mỗi ngày một lần. |

Version 2 thêm bài tập, khóa học, buổi live và nâng thưởng nhiệm vụ từ 15 lên 20 theo spec. Sự kiện đã trả theo version 1 giữ nguyên, không tính lại hồi tố. Cố ý không thưởng riêng cho chứng chỉ, vì chứng chỉ được cấp ngay sau khi hoàn thành khóa nên sẽ thưởng hai lần cho cùng một việc. Cũng chưa có thưởng "reviewer xác nhận đạt", vì hệ thống chưa có định nghĩa đạt của reviewer.

Coin = 50% EXP, làm tròn xuống theo từng award. Lên cấp thưởng `50 × cấp mới` Coin. Chấm lại một cuộc gọi không thay đổi phần thưởng. Không có luật nào cho đăng nhập, xem trang, thời gian mở, mua sắm hay tương tác xã hội.

### Cân bằng economy

`packages/utils/src/functions/office-economy.ts` mô phỏng ba kiểu người học qua luật thưởng hiện hành; `tests/office-economy.test.ts` khóa các mục tiêu cân bằng của spec, nên đổi giá hoặc luật mà phá cân bằng thì test đỏ. Kết quả hiện tại (ngày làm việc, chưa tiêu Coin):

| Kiểu | 1 ngày | 1 tuần | 1 tháng | 3 tháng |
| --- | --- | --- | --- | --- |
| Nhẹ: 1 bài/ngày, quiz cách ngày | L1 · 20 Coin | L2 · 230 | L4 · 1.055 | L7 · 3.165 |
| Đều đặn: 2 bài, 1 quiz, 1 cuộc gọi, ôn tập, xong kế hoạch | L2 · 215 | L4 · 1.035 | L9 · 5.085 | L14 · 13.855 |
| Rất tích cực | L3 · 490 | L6 · 2.250 | L12 · 9.305 | L19 · 25.940 |

Mục tiêu đang được test giữ: một phiên học ngắn đủ mua món rẻ nhất; người học thưa vẫn lên L2 trong tuần đầu; sau tuần đầu người học đều đặn mua được ít nhất 5 món; đồ huyền thoại (từ L22) vẫn ngoài tầm 3 tháng của người tích cực nhất; 3 tháng học không mua hết catalog đã mở khóa; một ngày rất tích cực không quá 800 EXP.

### Mua vật phẩm

`purchaseOfficeItem` chạy trong một transaction: khóa `office_profile`, trả lại giao dịch cũ nếu trùng `idempotencyKey`, đọc giá và cấp yêu cầu từ DB, kiểm tra số dư, ghi Coin âm, tạo `office_purchase`, thêm `office_inventory`, trừ số dư. `office_profile.coin_balance` có `CHECK >= 0`. Client chỉ gửi `itemKey` và `idempotencyKey`.

### Bố cục bàn

Bố cục là JSON độc lập renderer: `{ schemaVersion, templateKey, placements[{ inventoryId, zone, x, y, rotation, variant }] }`. Server kiểm tra lại toàn bộ bằng `validateOfficeLayout` (sở hữu, vùng, biên, ô dành riêng, va chạm, xoay, biến thể, số ô theo hạng) và lưu theo `revision` (optimistic concurrency, trả 409 khi lệch).

## Mô hình dữ liệu

Migration: `packages/db/src/migrations/0058_mp_office.sql`.

| Bảng | Vai trò |
| --- | --- |
| `office_event_outbox` | Sự kiện học chờ cấp thưởng, trạng thái và kết quả xử lý. |
| `office_profile` | Tổng EXP, cấp, số dư Coin, cấp đã chúc mừng, chế độ xem. |
| `office_xp_event` | Sổ cái EXP, chỉ thêm. |
| `office_coin_transaction` | Sổ cái Coin, chỉ thêm (`EARN`, `LEVEL_UP`, `PURCHASE`, `CORRECTION`). |
| `office_item` | Catalog theo tổ chức. |
| `office_purchase` | Giao dịch mua. |
| `office_inventory` | Vật phẩm sở hữu, duy nhất theo người và vật phẩm. |
| `office_workspace` | Bố cục và `revision`. |
| `office_skill_award` | Vật phẩm kỹ năng đã cấp, một dòng cho mỗi người và kỹ năng (migration 0065). |

Cấu hình: `organization.settings.office = { enabled, enabledAt }`, chỉ ghi được qua `PUT /office/settings` (admin). `ZUpdateOrganization` không nhận khóa này.

## Bảo mật và quyền riêng tư

- Mọi route học viên dùng `authMiddleware` + `orgMemberMiddleware` và chỉ tác động lên người đang đăng nhập; không nhận `profileId` từ client.
- `/office` đã được thêm vào danh sách route được phục vụ (`middlewares/internal-learning.ts`).
- Số dư, giá, cấp, quyền sở hữu đều đọc ở server.
- Sự kiện thưởng không chứa transcript hay ghi âm.
- `GET /office/colleagues` là route duy nhất trả dữ liệu của người khác: chỉ đọc, chỉ trong tổ chức của người gọi, và chỉ gồm tên, ảnh đại diện, cấp, tổng EXP, hạng, bố cục bàn và các vật đã đặt. Không trả số dư Coin, lịch sử, email hay kết quả học tập.
- Hiện chưa có công tắc để một nhân viên ẩn bàn của mình; đây là quyết định sản phẩm (mọi người thấy như nhau).

## Văn phòng 3D

- `scene/office-floor.ts`: mặt bằng 61×16 m theo kiểu văn phòng hạng A. Từ vách kính phía tây đi vào là sảnh đón dưới trần gỗ hạ thấp, quầy lễ tân trước tường thương hiệu có mảng tường cây, phòng họp kính, rồi lounge, pantry và góc giải trí ở phía nam. Tiếp theo là sàn làm việc lắp kính cả hai mặt dài: các khoang bàn xếp lưng tựa lưng vào một vách giữa, nên bàn nào cũng mở ra lối đi cạnh cửa kính nhìn xuống thành phố; giữa hai khối bàn có một khoảng nghỉ với bàn đứng. Kích thước và vị trí nằm ở `scene/office-plan.ts`.
- `scene/furniture.ts`, `scene/items.ts`: vật dụng ở bàn cá nhân và 20 vật phẩm catalog.
- `scene/office-plan.ts`: dữ liệu mặt bằng không phụ thuộc Three.js (ranh giới, điểm đến, các khu, hình vẽ cho bản đồ nhỏ).
- `scene/player.ts`: đi bộ (W A S D, mũi tên, phím điều hướng trên màn hình cảm ứng), kéo để nhìn, đi tới điểm bấm trên sàn, lướt tới một tư thế, va chạm, camera thứ nhất/thứ ba.
- `scene/office-scene.ts`: render theo yêu cầu, bóng đổ và environment map theo mức chất lượng, camera trực giao riêng cho chế độ trang trí, kéo-thả có snap lưới.
- Tương tác: bấm vào vật hoặc nhãn của vật ở bất kỳ khoảng cách nào, người dùng tự tiến lại trước vật rồi mới mở; phím **E** dùng vật đang nhìn khi đứng trong tầm 3,4 m. Menu **Đi nhanh** cho phép dùng mọi vật và dịch chuyển tới từng khu bằng bàn phím hoặc trình đọc màn hình.
- Không có WebGL 2 hoặc mất context: tự chuyển sang `/lms/office?unavailable=1`.
- Chất lượng: Thấp / Vừa / Cao; `prefers-reduced-motion` và Chế độ tập trung tắt chuyển động nền.

### Văn phòng chung và bàn thật của đồng nghiệp

- **Một văn phòng cho cả công ty**: sau phòng họp là một dãy khoang bàn chạy dọc hai bên lối đi. Mỗi khoang là bàn thật của một nhân viên, cùng kích thước và cùng lưới với khoang của chính người xem, và hiển thị đúng bố cục người đó đã lưu: vật trên bàn, trên tường và dưới sàn, đúng ô, đúng hướng xoay, đúng màu.
- **Chỗ ngồi**: thành viên đang hoạt động của tổ chức được xếp theo thứ tự gia nhập (`organizationmember.id`), nên ai cũng thấy cùng một người ở cùng một khoang. Mỗi tầng có 16 khoang; người xem có khoang riêng ở đầu văn phòng nên không chiếm khoang trên tầng. Tối đa 480 người mỗi lần tải; người xem luôn có mặt trong danh sách kể cả khi tổ chức đông hơn.
- **Bảng tên**: mỗi khoang có bảng tên nổi (tên, cấp, hạng). Bấm bảng tên hoặc nút **Ghé bàn** trong danh sách là đi tới đứng trước khoang của người đó; cũng có thể tự đi bộ tới.
- **Đồng nghiệp (P)**: bảng xếp hạng theo EXP với cấp, hạng, số vật trang trí và tầng; chọn tầng đang hiển thị ở đầu bảng. Ghé bàn một người ở tầng khác sẽ tự chuyển tầng.
- Vật dùng được (màn hình, tai nghe…) chỉ hoạt động ở khoang của chính mình; khoang của người khác chỉ để xem.
- Mã: `queries/office/colleagues.ts`, `services/office/colleagues.ts`, `components/office-people.svelte`, `scene/office-plan.ts` (`OFFICE_BAYS`), `OfficeScene.setSeats`.

### Văn phòng nhiều người chơi

Văn phòng là một không gian chung theo thời gian thực: ai đang mở `/office` thì hiện diện trong đó với tư cách chính mình.

- **Kết nối**: WebSocket `GET /office/live?organizationId=…` (`routes/office`, `services/office/live.ts`, `live-hub.ts`). Xác thực bằng phiên đăng nhập, kiểm tra origin, tư cách thành viên đang hoạt động và công tắc MP Office. Mỗi người chỉ có một kết nối; kết nối mới thay kết nối cũ.
- **Hiện diện**: mỗi client gửi vị trí tối đa 10 lần mỗi giây; server gom lại và phát theo nhịp 100 ms, chỉ những ai vừa di chuyển. Người đang ngồi ở bàn mình hiện trên ghế trong khoang của họ; người đang đi lại là một nhân vật có bảng tên, chuyển động được nội suy cho mượt. Khoang của người không online thì ghế trống.
- **Một văn phòng duy nhất**: không ai có phòng riêng. Bàn của người dùng là một khoang trong dãy bàn chung, đúng vị trí ghế của họ theo thứ tự gia nhập; mọi client dùng cùng một hệ tọa độ nên đứng cạnh bàn ai thì cả hai bên đều thấy đúng như vậy. Mỗi tầng có 16 khoang; người ở tầng khác không hiện trên tầng đang xem, và các vật dùng được cùng chế độ trang trí chỉ hoạt động ở tầng có bàn của mình (bấm **Bàn của tôi** hoặc **Trang trí** sẽ tự về tầng đó). Đầu văn phòng, cạnh vách kính, là sảnh đón nơi người mới vào xuất hiện trước khi ngồi vào bàn.
- **Trò chuyện**: khung chat chung của văn phòng (phím Enter), bong bóng thoại trên đầu người nói trong 6 giây, và năm biểu cảm nhanh. Giới hạn 200 ký tự, tối thiểu 0,7 giây giữa hai tin và 20 tin mỗi phút cho mỗi người. Tin nhắn không được lưu ở đâu cả.
- **Góc giải trí**: hai bàn cờ caro 12×12, năm quân liền nhau thì thắng. Luật nằm ở `@cio/utils/functions/office-live` và server là bên quyết định: client chỉ gửi ô muốn đi. Rời bàn hoặc mất kết nối giữa ván là thua; người đứng ngoài xem được ván đang chơi. Thắng thua không cộng EXP hay Coin, để phần thưởng vẫn chỉ đến từ việc học.
- **Giới hạn**: trạng thái nằm trong bộ nhớ của một tiến trình API. Chạy nhiều tiến trình API thì người ở tiến trình khác nhau sẽ không thấy nhau; cần Redis pub/sub trước khi scale ngang. Mỗi người tối đa 60 thao tác cờ caro mỗi phút. Khi admin tắt MP Office, mọi người đang trong văn phòng bị ngắt kết nối ngay; người bị gỡ khỏi tổ chức vẫn ở lại đến khi tự thoát. Chưa có chat riêng, chặn người dùng hay báo cáo tin nhắn.

### Đồ trang trí

Catalog có 49 vật phẩm (`packages/utils/src/constants/office-catalog.ts`), mỗi món một mô hình dựng bằng code trong `scene/items.ts`. Món càng đẹp càng cần cấp cao và nhiều Coin:

| Độ hiếm | Cấp mở khóa | Giá (Coin) | Ví dụ |
| --- | --- | --- | --- |
| Thường | 1–3 | 50–150 | Ống bút, chậu sen đá, đèn bàn |
| Khá hiếm | 2–8 | 200–500 | Quả địa cầu, đèn lava, kệ treo |
| Hiếm | 6–14 | 600–1.500 | Bonsai, bàn phím cơ, đèn LED lục giác, bể cá mini |
| Sử thi | 12–22 | 1.500–3.000 | Máy pha cà phê, biển neon, đàn guitar, kính thiên văn |
| Huyền thoại | 20–30 | 3.000–5.000 | Máy game thùng, quả cầu vàng, giá kiếm katana, đài phun nước |
| Thành tựu | Tặng khi lên cấp 2, 6, 12, 24 | Không bán | Cờ chào mừng, bảng tên, bảng Ngôi sao, cúp Vô địch |
| Kỹ năng | Nhận khi kỹ năng đạt mức 3 đã xác minh | Không bán | Tai nghe vàng, La bàn khai thác, Khiên chất lượng |

Tổ chức đã bật MP Office từ trước sẽ tự nhận các món mới khi có người mở cửa hàng.

### Bàn theo hạng

Nội thất của mỗi khoang do hạng của chủ bàn quyết định (`scene/bay-style.ts`), nên hạng cao trông khác hẳn chứ không chỉ nhiều đồ trang trí hơn:

| Hạng | Bàn | Ghế | Màn hình | Tường và sàn |
| --- | --- | --- | --- | --- |
| Tân binh | Mặt trắng, chân xám | Vải xám | Thường | Tường trắng ngà |
| Agent | Gỗ sồi, chân trắng | Vải xanh | Thường | Tường xanh nhạt |
| Agent Bạc | Gỗ sồi, chân và viền thép | Xanh ngọc, có tựa đầu | Rộng hơn | Tường xám xanh, thảm |
| Agent Vàng | Gỗ óc chó, viền vàng, đèn hắt | Xanh navy, có tựa đầu | Rộng hơn | Tường be, thảm, dải đèn trên tường |
| Senior | Óc chó tối, viền vàng, đèn hắt xanh | Da tối, tay vịn | Rộng nhất | Tường navy khung gỗ, thảm, dải đèn |
| Master | Mặt đen, chân và viền vàng, đèn hắt vàng | Đen khung vàng, tay vịn | Rộng nhất | Tường xanh đen khung vàng, thảm, dải đèn |

Khoang của chính người dùng cũng theo hạng của họ; lên hạng mới thì nội thất đổi ở lần vào kế tiếp.

### Hình ảnh

- Mặt trời chiều thấp chiếu xiên qua vách kính phía tây, khung kính đổ bóng dài trên sàn; ngoài kính là thành phố lúc hoàng hôn; mỗi ô kính có một vệt nắng mờ.
- Hậu kỳ (`scene/post.ts`) ở mức Vừa và Cao: đổ bóng tiếp xúc ở góc và dưới đồ vật (GTAO), quầng sáng nhẹ quanh đèn và vùng nắng (bloom), tone mapping. Kính, vệt nắng và bóng vẽ sẵn được loại khỏi bước đổ bóng.
- Hình học tĩnh của sàn và của từng khoang bàn được gộp theo vật liệu (`bake` trong `scene/kit.ts`) để giảm số lệnh vẽ.
- Dãy bàn đồng nghiệp có tường màu riêng cho từng khoang, đèn thả và cây dọc lối đi, tường gỗ với logo ở cuối dãy; trần có dầm gỗ; giữa sàn có một góc ngồi nhỏ.
- Bóng đổ của mặt trời chỉ vẽ lại khi cảnh thay đổi (đổi bố cục, đổi chế độ, nhân vật góc nhìn thứ ba di chuyển), không vẽ lại mỗi khung hình khi chỉ đi bộ.
- **Chế độ nhẹ cho máy không có GPU** (`setKitDetail('lite')` trong `scene/kit.ts`): bật ngay từ khung hình đầu khi trình duyệt dựng WebGL bằng CPU, hoặc khi lần vào trước trên thiết bị này từng chậm. Khi đó hộp không bo cạnh, đường cong thô hơn, vật liệu Lambert thay cho PBR, bỏ bóng vẽ sẵn và hai đèn phụ, dựng ở 75% độ phân giải, đồ đạc của khoang cách xa hơn 16 m và nhân vật xa hơn 24 m bị ẩn.
- **Tô điểm ảnh rẻ nhất có thể ở chế độ nhẹ**: ánh sáng của mọi vật đứng yên được tính sẵn một lần vào từng đỉnh (`shadeVertices` trong `scene/kit.ts`) rồi vẽ bằng vật liệu không tính sáng, nên các bề mặt khác màu gộp chung một lệnh vẽ; sàn gỗ không tính sáng; ảnh bề mặt dùng kiểu lọc rẻ; không sương mù; giao diện bỏ hiệu ứng kính mờ và lớp phủ tối viền. Phần sàn chung được gộp theo dải 6 m dọc văn phòng, dải nào ngoài khung nhìn hoặc xa hơn 27 m thì không vẽ.
- **Số đo** (Chromium dựng hình bằng CPU, 1366×768, mức Thấp, 16 khoang mỗi tầng, một người online): ngồi tại bàn nhìn vào màn hình 57 khung hình/giây, xoay nhìn quanh tại bàn 58–59, lối đi cạnh kính, lễ tân, lounge và góc giải trí 59–60. Trước các tối ưu này cùng phép đo cho 10–12 khung hình/giây (bố cục cũ) và 30 tại bàn (bố cục mới). Mỗi khung hình tại bàn còn khoảng 39 lệnh vẽ thay vì 85. Chưa đo với hàng chục người cùng đi lại trên một tầng.
- **Tự hạ chất lượng**: khi năm khung hình liên tiếp chậm hơn 90 ms, cảnh tự chuyển xuống mức Thấp cho lần vào đó. Đo trên Chromium dựng hình bằng CPU: mức Vừa khoảng 830 ms mỗi khung, sau khi tự hạ còn khoảng 100 ms.

### Giao diện góc nhìn thứ nhất

- **Vào là ngồi ở bàn**: `/office` là chế độ mặc định khi tổ chức bật MP Office (trừ khi người dùng đã chọn LMS 2D). Người dùng bắt đầu ở tư thế ngồi trên ghế của mình, nhìn vào màn hình; bấm phím di chuyển, bấm xuống sàn hoặc dùng một vật là đứng dậy. **Bàn của tôi (H)** đưa về ghế.
- **Điều khiển kiểu game**: bấm vào cảnh để khóa con trỏ, di chuột để nhìn, tâm màn hình là điểm ngắm. Bấm chuột để dùng vật đang ngắm, ghé bàn đồng nghiệp đang ngắm, hoặc đi tới điểm sàn đang ngắm. **Esc** thả con trỏ để dùng menu; mở bảng nào cũng tự thả. Tắt được trong Tùy chọn hiển thị (khi đó kéo chuột để nhìn và bấm trực tiếp vào vật). Màn hình cảm ứng vẫn kéo để nhìn.

Ở `/office` cảnh 3D chính là giao diện, nên mọi thứ trên màn hình phải trả lời ba câu hỏi: tôi đang ở đâu, tôi dùng được gì, tôi đi bằng cách nào.

- **Nhãn nổi trên vật** (`components/office-stage.svelte`): mỗi vật dùng được ở bàn có một nhãn gắn theo vị trí 3D, gồm icon và tên; khi trỏ hoặc nhìn vào thì hiện thêm mô tả và vật phóng nhẹ. Xa hơn 4,6 m nhãn thu lại thành icon, xa hơn 9 m thì ẩn và thay bằng biển chỉ đường của khu.
- **Biển chỉ đường**: mỗi khu có một biển ghi tên và khoảng cách; bấm vào là tới nơi sau một nhịp mờ ngắn.
- **Bấm sàn để đi**: di chuột trên sàn hiện vòng đích, bấm là đi tới đó; gặp vật cản thì dừng. Phím di chuyển hủy lộ trình đang đi.
- **Dock hành động** ở đáy màn hình: Bàn của tôi (H), Đi nhanh (M), Cửa hàng (B), Trang trí (T), Góc nhìn (V).
- **Bản đồ nhỏ** (`components/office-minimap.svelte`, từ 768 px trở lên): mặt bằng, vị trí và hướng nhìn, tên khu đang đứng; bấm một khu để tới đó.
- **Hướng dẫn điều khiển** (`components/office-guide.svelte`): hiện một lần ở lần vào đầu tiên, mở lại bằng nút **?** hoặc phím `?`; nội dung khác nhau cho chuột/bàn phím và màn hình cảm ứng.
- **HUD kính tối**: cấp, EXP, Coin ở góc trên trái; hướng dẫn, tùy chọn hiển thị và nút về LMS 2D ở góc trên phải. Nền tối trong mờ để đọc được trên mọi góc nhìn của cảnh sáng.
- **Đường về**: khi một vật ở bàn mở trang học 2D, trang đó (kể cả trang khóa học và bài học) hiện nút **Quay lại văn phòng** (`components/office-return.svelte`) cho tới khi người dùng chủ động chuyển sang LMS 2D.
- **Màn hình ở bàn hiện việc tiếp theo** (`scene/desk-screen.ts`): màn hình 3D trên bàn của chính người dùng vẽ động nhiệm vụ mở tiếp theo của hôm nay (ưu tiên bài học, đúng thứ tự màn hình sẽ mở), lý do, thời lượng, nút học/luyện và thanh tiến độ nhiệm vụ; xong kế hoạch thì chúc mừng, chưa có kế hoạch thì mời mở khóa học. Màn hình ở bàn đồng nghiệp vẫn là hình minh họa.
- **Bàn làm việc là nút "học tiếp"**: màn hình mở thẳng bài học tiếp theo trong nhiệm vụ hôm nay, tai nghe mở thẳng cuộc gọi luyện tập trong nhiệm vụ; khi hôm nay không còn nhiệm vụ loại đó thì mở trang Khóa học của tôi hoặc trang Luyện gọi như trước.
- **Phản hồi phần thưởng** (`components/office-reward-toast.svelte`): lần mở văn phòng sau khi học, một thông báo cho biết EXP, Coin và số nhiệm vụ vừa nhận kể từ lần xem trước (trình duyệt nhớ theo từng người và tổ chức). Vì thưởng do worker trả sau vài giây, khi quay lại từ một bài học văn phòng tự tải lại tối đa 5 lần, cách nhau 3 giây, cho tới khi EXP thay đổi.
- **Học ngay trong văn phòng** (`components/office-monitor.svelte`): mọi liên kết tới trang học trong văn phòng 3D (vật trên bàn, nhiệm vụ, MP Buddy, bảng xếp hạng, gợi ý) mở trên "màn hình máy tính" phủ lên bàn làm việc thay vì rời sang LMS 2D. Màn hình nhúng chính trang học thật (cùng domain, CSP `frame-ancestors self`), nên video, bài tập và cuộc gọi luyện tập có micro chạy y nguyên. Trang LMS hiện trên màn hình bỏ thanh bên và header (`components/office-monitor-frame.svelte`, nhận biết qua tham số `?office=monitor` ở trang đầu và qua khung cha ở các trang sau). **Về bàn làm việc** tắt màn hình, tải lại nhiệm vụ và chờ thưởng để hiện thông báo; nút mở toàn trang vẫn cho rời văn phòng khi cần.
- **Dành cho bạn** (`components/office-discover.svelte`, `GET /office/discover`): kệ sách mở bảng gợi ý cá nhân: khóa đang học dở (khóa được giao và sắp đến hạn lên trước, có tiến độ), kỹ năng của vị trí với mức hiện tại so với mục tiêu và bài luyện/khóa học cho kỹ năng còn thiếu, và khóa chưa học trong thư viện. Chưa chọn vị trí thì bảng mời chọn vị trí. Ở trang 2D bảng này cũng có, liên kết mở như trang thường.
- **Tour lần đầu ngắn**: lần đầu chỉ giới thiệu 9 điểm chính (cấp, Coin, chuỗi ngày học, Hôm nay, màn hình, cửa hàng, trang trí, trợ giúp); nút **?** mở tour đầy đủ.

## Dữ liệu giả cho môi trường dev

`pnpm --filter @cio/db db:seed:office-demo <organizationId>` cấp cho mọi thành viên chưa có vật phẩm MP Office một cấp độ, một bộ vật phẩm và một bố cục bàn hợp lệ, theo sáu kiểu người: bàn trống, mới bắt đầu, bừa bộn (đặt ngẫu nhiên, xoay lung tung), bình thường, chăm chút và sưu tầm. Kết quả cố định theo `profileId` nên chạy lại cho ra cùng một văn phòng. Vật phẩm ghi là `GRANT` và **không** có dòng sổ cái EXP/Coin tương ứng, nên chỉ dùng cho dev và demo, không chạy trên dữ liệu thật.

## Kiểm thử

| Loại | Vị trí | Chạy |
| --- | --- | --- |
| Unit | `packages/utils/tests/office-{level,rewards,workspace}.test.ts` | `pnpm --filter @cio/utils exec vitest run tests/office-level.test.ts tests/office-rewards.test.ts tests/office-workspace.test.ts` |
| Tích hợp (Postgres thật) | `apps/api/src/__tests__/office.integration.test.ts` | `EMPLOYEE_TEST_DATABASE_URL=postgresql://…/xxx_test pnpm --filter @cio/api exec vitest run src/__tests__/office.integration.test.ts` |
| E2E | `e2e/mp/office.spec.ts` | Xem `e2e/README.md` |

Unit test gồm mô phỏng economy 7/30/90 ngày cho ba kiểu người học. Ảnh chụp màn hình thật từ lần chạy E2E nằm ở `prd/mp-office/screenshots/`.

Kết quả lần chạy ngày 29/11/2026 trên máy dev (Windows, Node 26, Postgres 16):

- Unit: 45/45 đạt.
- Tích hợp: 19/19 đạt.
- E2E: 8/8 đạt (đồng nghiệp ở đúng khoang bàn của họ, ghé bàn từ bảng tên và từ bảng xếp hạng; vòng lặp học → thưởng → lên cấp → mua → trang trí → tải lại; đi bộ góc nhìn thứ nhất và thứ ba, nhãn vật, bản đồ nhỏ và phím tắt; hướng dẫn điều khiển chỉ hiện một lần; bấm nhãn vật mở trang học thật rồi quay lại văn phòng; chuyển 3D ↔ 2D; laptop 1280×720 và mobile 390×844).
- Build: `@cio/api`, `@cio/jobs-worker`, `@cio/dashboard` đều build được. Three.js nằm trong một chunk riêng khoảng 540 KB chưa nén, chỉ tải khi mở `/office` hoặc khi cần ảnh vật phẩm.
- `pnpm --filter @cio/utils test`: 474/475; ca còn lại là snapshot `ZPublicApiCourseStructureResponse` (`videoWatchThreshold`) đã lệch từ trước, không liên quan MP Office.

## Hạn chế và nợ kỹ thuật

- Chưa đo FPS, bộ nhớ hay kích thước bundle trên máy agent thật.
- Chưa có job đối soát tự động cho trường hợp ghi outbox thất bại trong savepoint.
- Admin chưa chỉnh được luật thưởng và catalog trên giao diện; luật đang là hằng số version 2 trong `office-rewards.ts`.
- Ảnh vật phẩm ở shop và trang 2D được render bằng WebGL; khi không có WebGL sẽ hiện icon theo vùng.
- Camera góc nhìn thứ ba chưa tránh vật cản.
- Danh sách đồng nghiệp tải một lần tối đa 480 người kèm bố cục, chưa phân trang phía server và chưa tự cập nhật khi người khác đổi bàn.
- Mỗi tầng có 16 khoang; tổ chức đông người phải chuyển tầng bằng bảng Đồng nghiệp, chưa có thang hay cửa giữa các tầng.
- Hình ảnh đã có ánh sáng và hậu kỳ nhưng mô hình vẫn là low-poly dựng bằng code; ảnh trong thư mục `screenshots/` chụp từ trình duyệt kiểm thử dựng bằng CPU nên ở mức Thấp, không có bóng đổ và hậu kỳ.
- Đi theo cú bấm trên sàn đi thẳng, chưa tìm đường vòng qua vật cản; nhãn nổi chưa bị che khi vật nằm sau vách.
- Trang khóa học hiện trên màn hình văn phòng vẫn giữ thanh nội dung của khóa (danh sách bài, nút tiếp theo); Esc chỉ đóng màn hình khi con trỏ không ở trong trang học.
- E2E chạy trên dữ liệu seed, chưa tự dựng dữ liệu như `learning-journey.spec.ts`.
- Dark mode chưa được rà riêng cho cảnh 3D.

## Việc tiếp theo

1. Đo hiệu năng trên laptop GPU tích hợp, đặt ngưỡng tự hạ chất lượng.
2. Redis pub/sub cho `/office/live` trước khi chạy nhiều tiến trình API.
3. Admin chỉnh luật thưởng có version và catalog.
4. Thay mô hình procedural bằng GLB khi có họa sĩ hoặc gói asset đã cấp phép.
