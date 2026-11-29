# MP Office

## Trạng thái

- Phase 1 (My Desk vertical slice) đã triển khai và chạy được end-to-end trên môi trường dev.
- Mặc định **tắt**. Admin bật ở *Cài đặt → Tùy chỉnh LMS → MP Office*.
- Chưa làm: nhiệm vụ ngày, MP Buddy AI, Skill Tree, avatar tùy biến, pet, social, league, mùa, Boss Challenge, nhiệm vụ đội nhóm. Xem [Việc tiếp theo](#việc-tiếp-theo).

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
| Đồng nghiệp là nhân vật nền ẩn danh | Chưa có lớp quyền riêng tư (Phase 4), nên không hiển thị người thật hay trạng thái online của ai. |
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

### Luật thưởng (version 1)

| Luật | EXP | Điều kiện |
| --- | ---: | --- |
| `LESSON_COMPLETED` | 20 | Mỗi bài một lần; bài được ghi nhận lần đầu sau `enabledAt`. |
| `PRACTICE_COMPLETED` | 40 | Cuộc gọi đã kết thúc và có điểm AI; tối đa 3 cuộc mỗi ngày. |
| `PRACTICE_PASSED` | 20 | Cuộc gọi đạt ở lần chấm đầu tiên. |
| `PRACTICE_HARD_PASSED` | 40 | Đạt trên kịch bản độ khó HARD. |

Coin = 50% EXP, làm tròn xuống theo từng award. Lên cấp thưởng `50 × cấp mới` Coin. Chấm lại một cuộc gọi không thay đổi phần thưởng. Không có luật nào cho đăng nhập, xem trang, thời gian mở, mua sắm hay tương tác xã hội.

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

Cấu hình: `organization.settings.office = { enabled, enabledAt }`, chỉ ghi được qua `PUT /office/settings` (admin). `ZUpdateOrganization` không nhận khóa này.

## Bảo mật và quyền riêng tư

- Mọi route học viên dùng `authMiddleware` + `orgMemberMiddleware` và chỉ tác động lên người đang đăng nhập; không nhận `profileId` từ client.
- `/office` đã được thêm vào danh sách route được phục vụ (`middlewares/internal-learning.ts`).
- Số dư, giá, cấp, quyền sở hữu đều đọc ở server.
- Sự kiện thưởng không chứa transcript hay ghi âm.
- Không có dữ liệu của người khác trong văn phòng 3D.

## Văn phòng 3D

- `scene/office-floor.ts`: sàn mở 18×12 m, vách kính nhìn ra thành phố, tường thương hiệu, ba cụm bàn đồng nghiệp, phòng họp kính, lounge và pantry, bàn đứng.
- `scene/furniture.ts`, `scene/items.ts`: vật dụng ở bàn cá nhân và 20 vật phẩm catalog.
- `scene/office-plan.ts`: dữ liệu mặt bằng không phụ thuộc Three.js (ranh giới, điểm đến, các khu, hình vẽ cho bản đồ nhỏ).
- `scene/player.ts`: đi bộ (W A S D, mũi tên, phím điều hướng trên màn hình cảm ứng), kéo để nhìn, đi tới điểm bấm trên sàn, lướt tới một tư thế, va chạm, camera thứ nhất/thứ ba.
- `scene/office-scene.ts`: render theo yêu cầu, bóng đổ và environment map theo mức chất lượng, camera trực giao riêng cho chế độ trang trí, kéo-thả có snap lưới.
- Tương tác: bấm vào vật hoặc nhãn của vật ở bất kỳ khoảng cách nào, người dùng tự tiến lại trước vật rồi mới mở; phím **E** dùng vật đang nhìn khi đứng trong tầm 3,4 m. Menu **Đi nhanh** cho phép dùng mọi vật và dịch chuyển tới từng khu bằng bàn phím hoặc trình đọc màn hình.
- Không có WebGL 2 hoặc mất context: tự chuyển sang `/lms/office?unavailable=1`.
- Chất lượng: Thấp / Vừa / Cao; `prefers-reduced-motion` và Chế độ tập trung tắt chuyển động nền.

### Giao diện góc nhìn thứ nhất

Ở `/office` cảnh 3D chính là giao diện, nên mọi thứ trên màn hình phải trả lời ba câu hỏi: tôi đang ở đâu, tôi dùng được gì, tôi đi bằng cách nào.

- **Nhãn nổi trên vật** (`components/office-stage.svelte`): mỗi vật dùng được ở bàn có một nhãn gắn theo vị trí 3D, gồm icon và tên; khi trỏ hoặc nhìn vào thì hiện thêm mô tả và vật phóng nhẹ. Xa hơn 4,6 m nhãn thu lại thành icon, xa hơn 9 m thì ẩn và thay bằng biển chỉ đường của khu.
- **Biển chỉ đường**: mỗi khu có một biển ghi tên và khoảng cách; bấm vào là tới nơi sau một nhịp mờ ngắn.
- **Bấm sàn để đi**: di chuột trên sàn hiện vòng đích, bấm là đi tới đó; gặp vật cản thì dừng. Phím di chuyển hủy lộ trình đang đi.
- **Dock hành động** ở đáy màn hình: Bàn của tôi (H), Đi nhanh (M), Cửa hàng (B), Trang trí (T), Góc nhìn (V).
- **Bản đồ nhỏ** (`components/office-minimap.svelte`, từ 768 px trở lên): mặt bằng, vị trí và hướng nhìn, tên khu đang đứng; bấm một khu để tới đó.
- **Hướng dẫn điều khiển** (`components/office-guide.svelte`): hiện một lần ở lần vào đầu tiên, mở lại bằng nút **?** hoặc phím `?`; nội dung khác nhau cho chuột/bàn phím và màn hình cảm ứng.
- **HUD kính tối**: cấp, EXP, Coin ở góc trên trái; hướng dẫn, tùy chọn hiển thị và nút về LMS 2D ở góc trên phải. Nền tối trong mờ để đọc được trên mọi góc nhìn của cảnh sáng.
- **Đường về**: khi một vật ở bàn mở trang học 2D, trang đó hiện nút **Quay lại văn phòng** (`components/office-return.svelte`) cho tới khi người dùng chủ động chuyển sang LMS 2D.

## Kiểm thử

| Loại | Vị trí | Chạy |
| --- | --- | --- |
| Unit | `packages/utils/tests/office-{level,rewards,workspace}.test.ts` | `pnpm --filter @cio/utils exec vitest run tests/office-level.test.ts tests/office-rewards.test.ts tests/office-workspace.test.ts` |
| Tích hợp (Postgres thật) | `apps/api/src/__tests__/office.integration.test.ts` | `EMPLOYEE_TEST_DATABASE_URL=postgresql://…/xxx_test pnpm --filter @cio/api exec vitest run src/__tests__/office.integration.test.ts` |
| E2E | `e2e/mp/office.spec.ts` | Xem `e2e/README.md` |

Unit test gồm mô phỏng economy 7/30/90 ngày cho ba kiểu người học. Ảnh chụp màn hình thật từ lần chạy E2E nằm ở `prd/mp-office/screenshots/`.

Kết quả lần chạy ngày 29/11/2026 trên máy dev (Windows, Node 26, Postgres 16):

- Unit: 45/45 đạt.
- Tích hợp: 18/18 đạt.
- E2E: 7/7 đạt (vòng lặp học → thưởng → lên cấp → mua → trang trí → tải lại; đi bộ góc nhìn thứ nhất và thứ ba, nhãn vật, bản đồ nhỏ và phím tắt; hướng dẫn điều khiển chỉ hiện một lần; bấm nhãn vật mở trang học thật rồi quay lại văn phòng; chuyển 3D ↔ 2D; laptop 1280×720 và mobile 390×844).
- Build: `@cio/api`, `@cio/jobs-worker`, `@cio/dashboard` đều build được. Three.js nằm trong một chunk riêng khoảng 540 KB chưa nén, chỉ tải khi mở `/office` hoặc khi cần ảnh vật phẩm.
- `pnpm --filter @cio/utils test`: 474/475; ca còn lại là snapshot `ZPublicApiCourseStructureResponse` (`videoWatchThreshold`) đã lệch từ trước, không liên quan MP Office.

## Hạn chế và nợ kỹ thuật

- Chưa đo FPS, bộ nhớ hay kích thước bundle trên máy agent thật.
- Chưa có job đối soát tự động cho trường hợp ghi outbox thất bại trong savepoint.
- Chưa có màn hình admin cho luật thưởng, catalog, sự kiện `FAILED`, phân tích economy.
- Ảnh vật phẩm ở shop và trang 2D được render bằng WebGL; khi không có WebGL sẽ hiện icon theo vùng.
- Camera góc nhìn thứ ba chưa tránh vật cản.
- Đi theo cú bấm trên sàn đi thẳng, chưa tìm đường vòng qua vật cản; nhãn nổi chưa bị che khi vật nằm sau vách.
- Trang học mở từ vật ở bàn vẫn là giao diện LMS 2D kèm nút quay lại, chưa hiển thị ngay trong văn phòng.
- E2E chạy trên dữ liệu seed, chưa tự dựng dữ liệu như `learning-journey.spec.ts`.
- Dark mode chưa được rà riêng cho cảnh 3D.

## Việc tiếp theo

1. Đo hiệu năng trên laptop GPU tích hợp, đặt ngưỡng tự hạ chất lượng.
2. Phase 2: admin chỉnh luật và catalog, đối soát, hạng mở template mới, avatar cơ bản.
3. Phase 3: nhiệm vụ ngày từ Skill Journey và Practice Home, cuộc gọi gợi ý ở tai nghe, MP Buddy.
4. Thay mô hình procedural bằng GLB khi có họa sĩ hoặc gói asset đã cấp phép.
