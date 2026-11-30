MP OFFICE
## AI-Powered Gamified Learning Experience Platform

# 1. Vai trò và sứ mệnh

Bạn đồng thời đảm nhiệm vai trò Principal Full-stack Engineer, Product Designer, Game Designer, 3D Web Engineer và Learning Experience Architect.

Nhiệm vụ của bạn là nghiên cứu, thiết kế và trực tiếp phát triển **MP Office** cho MP Learning — nền tảng đào tạo nội bộ dành cho nhân viên chăm sóc khách hàng (CSKH), telesale và các vị trí nghiệp vụ của MP Transformation (MPT).

Mục tiêu không phải bổ sung vài tính năng gamification vào LMS, mà là chuyển đổi trải nghiệm học tập thành một **Learning Experience Platform (LXP) kết hợp Career RPG, Cozy Game, AI Simulation và Virtual Office**.

Hãy xây dựng sản phẩm có bản sắc riêng, đủ đẹp để giới thiệu với ban lãnh đạo, đủ thú vị để nhân viên muốn sử dụng mỗi ngày, đồng thời tạo ra giá trị đào tạo có thể đo lường được.

**Triết lý sản phẩm:**

> Mỗi ngày một nhiệm vụ. Mỗi kỹ năng một bước tiến. Mỗi Agent một hành trình riêng.

Nhân viên không đăng nhập chỉ để hoàn thành khóa học. Họ đăng nhập vào một thế giới làm việc của riêng mình, nơi mọi hoạt động học tập có ý nghĩa đều góp phần phát triển không gian cá nhân, bộ sưu tập, thành tựu và năng lực nghề nghiệp.

**Product inspiration:**

- My Dream Setup: tùy biến phòng và bàn làm việc 3D.
- Spirit City: Lofi Sessions: cozy workspace, avatar, thú cưng và cảm giác sở hữu.
- The Sims: trang trí, lựa chọn vật phẩm và thể hiện cá tính.
- Animal Crossing: bộ sưu tập, tương tác xã hội và nội dung theo mùa.
- Duolingo: nhiệm vụ ngắn, progression, streak và league.
- Habitica: biến mục tiêu hàng ngày thành nhiệm vụ RPG.
- Attensi: đào tạo thông qua game mô phỏng nghiệp vụ.
- Centrical: gamification dành cho contact center.
- Degreed: kỹ năng, lộ trình nghề nghiệp và học tập cá nhân hóa.

Học hỏi các nguyên lý thiết kế, không sao chép giao diện, tài nguyên hoặc nhận diện của những sản phẩm trên.

---

# 2. Nghiên cứu repository trước khi triển khai

Trước khi viết code, hãy đọc và kiểm tra thực tế repository.

Không được dựa hoàn toàn vào mô tả trong prompt này nếu code hiện tại đã thay đổi.

Ưu tiên nghiên cứu:

- `AGENTS.md`
- `README.md`
- `ARCHITECHTURE.md`
- `prd/gamification/README.md`
- `prd/learning-paths/README.md`
- `prd/agent-knowledge-base/README.md`
- `prototypes/gamification/`
- `prototypes/skill-journey/`
- `apps/dashboard/src/routes/(app)/lms/`
- `apps/dashboard/src/lib/features/lms/`
- `apps/dashboard/src/lib/features/practice/`
- `apps/dashboard/src/lib/features/skills/`
- `apps/api/src/routes/practice/`
- `apps/api/src/services/practice/`
- `apps/api/src/services/skills/`
- `apps/api/src/services/skills/journey.ts`
- `apps/api/src/services/skills/practice.ts`
- `packages/db/src/schema.ts`
- `packages/db/src/queries/`
- `packages/core/`
- `packages/jobs/`
- `packages/ui/`
- `packages/utils/`
- `e2e/`

## 2.1. Kiến trúc hiện tại

MP Learning là monorepo pnpm + Turborepo, tùy biến từ ClassroomIO, giao diện tiếng Việt mặc định, triển khai cho một tổ chức MPT.

- Frontend: SvelteKit, Svelte 5 runes, TypeScript, Tailwind CSS 4, bits-ui.
- Backend: Hono, Zod.
- Database: PostgreSQL, Drizzle ORM.
- Background jobs: Redis, BullMQ và worker hiện có.
- Design system: `@cio/ui`.
- i18n: sử dụng hệ thống dịch thuật hiện có.
- Namespace `@cio/*`, bảng dữ liệu và cookie hiện có được giữ để tương thích.

Tuân thủ kiến trúc:

**Route → Service → Query**

Route xử lý HTTP, authentication, authorization, validation và serialization.

Service xử lý business logic, transaction và orchestration.

Query xử lý thao tác cơ sở dữ liệu thuần bằng Drizzle.

Zod schema dùng chung đặt tại `@cio/utils/validation` theo convention thực tế.

Khi thay đổi database schema, tạo migration và regenerate type theo quy trình hiện có, bao gồm `pnpm generate-types` trong `packages/db` nếu vẫn là lệnh chuẩn.

Không thay đổi framework, không viết lại LMS, không chuyển sang React, không xây một backend độc lập nếu không thật sự cần thiết.

## 2.2. Những năng lực phải tái sử dụng

Repo hiện có nền tảng cho:

- Khóa học, bài học, bài tập, quiz và chương trình đào tạo.
- Tiến độ học tập và chứng chỉ.
- AI Assistant.
- Practice: kịch bản, khách hàng AI, cuộc gọi giọng nói, ghi âm, transcript, chấm điểm, review và giao bài luyện.
- Thư viện kỹ năng.
- Vị trí công việc và mức kỹ năng mục tiêu.
- Skill Journey, role readiness, bằng chứng năng lực và đề xuất bài luyện tiếp theo.
- Quản lý nhân viên, tổ chức, phân quyền và báo cáo.
- Gamification PRD và prototype có sẵn.

Phải xác minh trạng thái thực tế của từng module: đã triển khai, triển khai một phần hay mới tồn tại dưới dạng PRD.

**Không tạo hệ thống thứ hai cho những nghiệp vụ đã tồn tại.**

MP Office là experience layer kết nối các năng lực hiện tại thành trải nghiệm mới.

---

# 3. Product Vision

MP Office là một văn phòng ảo 3D, nơi mỗi nhân viên có:

- Bàn làm việc cá nhân.
- Avatar riêng.
- Hồ sơ phát triển nghề nghiệp.
- Danh hiệu và cấp độ.
- Kho vật phẩm.
- Bộ sưu tập.
- Trợ lý huấn luyện AI.
- Nhiệm vụ học tập cá nhân hóa.
- Thành tích và bằng chứng năng lực.
- Không gian tương tác với đồng nghiệp.

Khi nhân viên học tập và tiến bộ, thế giới của họ dần phát triển theo.

## 3.1. Ba trụ cột giá trị

| Trụ cột | Giá trị |
|---|---|
| Engagement | Nhân viên cảm thấy hứng thú, muốn quay lại và có cảm giác sở hữu. |
| Learning Experience | Học đúng nội dung, đúng thời điểm, phù hợp với năng lực và mục tiêu nghề nghiệp. |
| Business Impact | Cải thiện kỹ năng, giảm thời gian đạt chuẩn nghiệp vụ và nâng cao chất lượng phục vụ khách hàng. |

Không hy sinh hiệu quả đào tạo để tối ưu số lần mở ứng dụng hoặc thời gian sử dụng.

## 3.2. Core Gameplay Loop

Nhận nhiệm vụ cá nhân hóa → Học kiến thức → Luyện tập thực chiến với AI → Nhận đánh giá → Học lại đúng phần còn yếu → Nhận EXP và Coin → Mở khóa vật phẩm → Trang trí bàn làm việc → Ghi nhận tiến bộ → Nhận nhiệm vụ phù hợp tiếp theo.

Vòng lặp lý tưởng kéo dài khoảng 5–15 phút, phù hợp với thời gian đào tạo trong ca làm việc.

Không khuyến khích nhân viên học ngoài giờ chỉ để giữ streak hoặc tranh thứ hạng.

## 3.3. Ba hệ thống progression độc lập

1. **EXP và Office Level:** thể hiện quá trình tham gia, tích lũy và phát triển trong MP Office.
2. **Coin và Collection:** phục vụ sở hữu, trang trí và cá nhân hóa.
3. **Skill Mastery và Career Readiness:** phản ánh năng lực nghiệp vụ dựa trên bằng chứng, đánh giá và tiêu chuẩn vị trí.

Không được suy diễn rằng người có level cao chắc chắn có năng lực cao hơn.

Office Level và Office Rank không phải chức danh, cấp bậc nhân sự, căn cứ lương thưởng hoặc quyết định thăng chức.

---

# 4. Information Architecture — Thế giới MP Office

Thiết kế MP Office thành một thế giới có nhiều khu vực liên kết với nhau.

| Khu vực | Chức năng |
|---|---|
| My Desk | Bàn làm việc cá nhân, trang chủ học viên. |
| Mission Board | Nhiệm vụ ngày, tuần, nhiệm vụ được giao. |
| Training Academy | Khóa học, bài học, chương trình đào tạo. |
| Simulation Arena | Luyện tập AI và thử thách nghiệp vụ. |
| Knowledge Library | Tìm kiếm kiến thức, SOP và tài liệu được phép truy cập. |
| Career Center | Skill Tree, Skill Passport và lộ trình nghề nghiệp. |
| MP Shop | Mua vật phẩm và xem bộ sưu tập. |
| Inventory & Wardrobe | Kho đồ, bố cục bàn và trang phục avatar. |
| Team Room | Không gian đội, nhiệm vụ chung và tương tác đồng nghiệp. |
| Hall of Fame | Ghi nhận thành tựu tự nguyện chia sẻ. |
| Event Plaza | Sự kiện nội bộ, thử thách và nội dung theo mùa. |

Không nhất thiết xây từng khu vực thành một cảnh 3D độc lập. Các trang nghiệp vụ phức tạp tiếp tục sử dụng UI 2D phù hợp.

## 4.1. Ba cấp độ không gian

**Cấp 1 — My Desk**

Một góc làm việc 3D riêng, được tùy biến sâu và phản ánh hành trình phát triển của người học.

**Cấp 2 — Team Office**

Không gian chung của đội, có bàn của đồng nghiệp và khu vực thành tích chung.

**Cấp 3 — MP Tower**

Tòa nhà ảo với các khu triển lãm theo chủ đề, tầng Office Rank, khu sự kiện và sảnh vinh danh.

MP Tower là hướng phát triển dài hạn. Không xây multiplayer metaverse phức tạp ngay từ đầu.

## 4.2. Navigation

Khi MP Office được bật, người học có thể chọn MP Office làm trang chủ mặc định.

Ưu tiên một route riêng, ví dụ `/lms/office`, sau khi xác minh cấu trúc route thực tế.

Luôn giữ quyền truy cập trực tiếp đến mọi chức năng LMS hiện tại.

Có hai chế độ:

- Office Mode: trải nghiệm 3D.
- Classic Mode: giao diện LMS 2D.

Ghi nhớ lựa chọn của người dùng. Người dùng không bị giảm EXP, Coin, phần thưởng hoặc quyền truy cập khi chọn chế độ 2D.

Khi admin tắt MP Office, LMS hoạt động bình thường như trước.

---

# 5. My Desk — Tính năng nhận diện của sản phẩm

My Desk phải là một góc văn phòng 3D thực sự, không phải ảnh nền tĩnh được gắn nút HTML lên trên.

Không gian ban đầu gồm sàn, tường, cửa sổ, bàn, ghế, avatar, màn hình, headset, bảng ghim, lịch, đèn, kệ cúp và các vị trí đặt đồ.

Các vật chức năng là một phần của thiết kế trải nghiệm.

| Vật thể | Hành động khi tương tác |
|---|---|
| Màn hình máy tính | Mở khóa học và bài học tiếp theo. |
| Headset hoặc điện thoại | Mở AI Practice hoặc cuộc gọi ca trực. |
| Bảng ghim | Mở nhiệm vụ ngày, tuần, nhiệm vụ được giao. |
| Kệ sách | Mở Knowledge Library. |
| Kệ cúp | Mở thành tích, chứng chỉ và Skill Passport. |
| Chậu cây | Xem quá trình duy trì thói quen học tập. |
| Lịch để bàn | Mở lịch đào tạo và buổi live. |
| Cốc cà phê | Bắt đầu phiên ôn tập nhanh. |
| Balo hoặc ngăn kéo | Mở inventory. |
| Gương hoặc móc áo | Mở tủ đồ avatar. |
| Trợ lý MP Buddy | Mở AI Coach và gợi ý học tập. |

Vật chức năng luôn tồn tại về mặt logic, không thể bị xóa khiến người dùng mất quyền truy cập tính năng.

Người dùng có thể thay đổi kiểu dáng của vật chức năng, nhưng hotspot và chức năng phải được giữ nguyên.

## 5.1. Smart Desk

Bàn làm việc thay đổi theo ngữ cảnh:

- Có bài luyện mới: đèn headset phát sáng nhẹ.
- Có nhiệm vụ: bảng ghim xuất hiện note mới.
- Đến kỳ ôn tập: cốc cà phê hoặc sách có indicator.
- Có chứng chỉ mới: kệ cúp xuất hiện hiệu ứng.
- Đủ EXP lên cấp: HUD hiển thị trạng thái level-up.
- Có vật phẩm chưa đặt: ngăn kéo hoặc inventory có indicator.
- Có lời khen từ đồng nghiệp: bảng ghim có note kudos.
- Có buổi đào tạo sắp diễn ra: lịch để bàn hiển thị nhắc nhở.

Không sử dụng hiệu ứng nhấp nháy liên tục gây mất tập trung. Tất cả trạng thái phải có cách hiển thị tương đương trong UI 2D.

## 5.2. Chế độ tập trung

Thêm Focus Mode cho người muốn học yên tĩnh:

- Giảm HUD.
- Tắt hiệu ứng trang trí.
- Tùy chọn âm thanh môi trường.
- Mở nhanh nhiệm vụ đang thực hiện.
- Không hiển thị leaderboard, thông báo xã hội hoặc quảng bá cửa hàng.

Không thưởng EXP cho việc chỉ bật Focus Mode hoặc để ứng dụng mở.

---

# 6. Art Direction — Chất lượng hình ảnh là ưu tiên số một

MP Office phải có chất lượng hình ảnh đủ để trở thành điểm khác biệt của MP Learning.

Một giao diện chỉ chạy được nhưng thiếu thẩm mỹ không được xem là hoàn thành.

## 6.1. Phong cách hình ảnh

- Premium stylized 3D low-poly.
- Cozy miniature office diorama.
- Góc nhìn isometric hoặc orthographic three-quarter.
- Tỷ lệ vật thể nhất quán, dễ nhận biết.
- Bề mặt matte, cạnh bo nhẹ, màu sắc có chiều sâu.
- Ambient occlusion và contact shadow tinh tế.
- Ánh sáng mềm, không gian ấm áp nhưng vẫn chuyên nghiệp.
- Nhận diện MPT được áp dụng có chọn lọc, không phủ màu thương hiệu lên mọi vật thể.
- Avatar thân thiện, trưởng thành, không tạo cảm giác đây là phần mềm dành cho trẻ em.

Tránh:

- Các primitive cube thô sơ làm sản phẩm cuối.
- Vật phẩm trộn từ nhiều bộ asset không cùng phong cách.
- Phòng 3D tối, rỗng, thiếu ánh sáng hoặc sai tỷ lệ.
- Bố cục HUD dày đặc như dashboard quản trị.
- Giao diện lạm dụng gradient, glassmorphism, neon và hiệu ứng phát sáng.
- Dùng emoji làm vật phẩm chính thức.
- Làm mọi tính năng bằng modal.
- Sao chép hình thức game mobile thiếu phù hợp môi trường doanh nghiệp.

## 6.2. Design System

Trước khi triển khai giao diện, định nghĩa một hệ thống thiết kế mở rộng từ `@cio/ui`.

Bao gồm:

- Color tokens.
- Typography.
- Spacing scale.
- Border radius.
- Elevation và shadow.
- Iconography.
- Motion tokens.
- Rarity tokens.
- Surface tokens.
- Interaction states.
- Loading, empty, error và locked states.

Thiết kế UI 3D và UI 2D như hai phần của cùng một sản phẩm.

Không tạo một design system thứ hai xung đột với hệ thống hiện có.

## 6.3. Theme

Chuẩn bị kiến trúc hỗ trợ nhiều theme:

- MP Signature.
- Cozy Office.
- Minimalist.
- Scandinavian.
- Japanese Zen.
- Botanical.
- Vintage.
- Gaming Setup.
- Cyberpunk.
- Space Station.
- Tết Việt Nam.
- Seasonal Collections.

MVP chỉ cần một số theme có chất lượng tốt, không cần triển khai toàn bộ.

Mỗi theme có palette, vật liệu, môi trường, bộ vật phẩm và ánh sáng được thiết kế nhất quán.

## 6.4. Camera và chuyển động

Camera mặc định isometric, có giới hạn xoay và zoom phù hợp.

Các camera preset:

- Overview: toàn cảnh bàn.
- Learning: tập trung vào màn hình.
- Practice: tập trung vào headset.
- Collection: tập trung vào kệ cúp.
- Edit: góc nhìn thuận tiện cho sắp xếp.
- Avatar: xem nhân vật và trang phục.

Chuyển cảnh sử dụng easing phù hợp, không giật và không gây chóng mặt.

- UI microinteraction: khoảng 150–300 ms.
- Camera transition: khoảng 400–800 ms.
- Celebration: ngắn, có thể bỏ qua.

Các giá trị là mục tiêu thiết kế, được điều chỉnh sau khi kiểm thử trực quan.

Tôn trọng `prefers-reduced-motion`.

## 6.5. Game Feel

Tạo cảm giác phần thưởng có trọng lượng:

- Hover vật phẩm có outline và chuyển động nhẹ.
- Vật phẩm mới xuất hiện trong inventory với trạng thái New.
- Khi mua, giao diện phản hồi rõ và cập nhật ví.
- Khi đặt vật phẩm, có snapping và animation phù hợp.
- Khi lên cấp, có celebration riêng.
- Khi hoàn thành bộ sưu tập, có khoảnh khắc mở khóa.
- Khi nhận chứng chỉ, có animation trưng bày lên kệ cúp.
- Pet có một số idle animation nhẹ.

Âm thanh là tùy chọn, có nút mute, mặc định không tự phát âm thanh gây ảnh hưởng môi trường văn phòng.

## 6.6. Quality Gate cho hình ảnh

Trước khi coi một giao diện là hoàn thành:

1. Xây dựng mockup hoặc prototype thể hiện bố cục mục tiêu.
2. Triển khai bằng component thật và dữ liệu thật hoặc fixture được ghi rõ.
3. Chạy ứng dụng.
4. Dùng Playwright hoặc công cụ browser testing hiện có để chụp màn hình.
5. Tự kiểm tra bố cục, khoảng cách, tràn chữ, contrast, camera, clipping, tỷ lệ vật thể, trạng thái và animation.
6. Sửa lỗi trực quan trước khi chuyển sang tính năng tiếp theo.

Kiểm tra tối thiểu desktop 1440×900, laptop 1280×720 và mobile khoảng 390×844.

Kiểm tra light/dark mode nếu repo hỗ trợ.

Mỗi milestone phải có screenshot thực tế. Nếu môi trường hỗ trợ, bổ sung video hoặc GIF ngắn.

Không dùng mockup làm bằng chứng rằng code đã chạy thành công.

---

# 7. Hệ thống EXP, Office Level và Office Rank

EXP thể hiện tiến trình tích lũy.

EXP hợp lệ không bị mất khi nghỉ học, nghỉ phép, không đăng nhập hoặc thua thử thách.

Tiêu Coin không ảnh hưởng EXP.

## 7.1. Nguồn EXP

| Sự kiện | EXP mặc định | Điều kiện |
|---|---:|---|
| Ôn tập nhanh | 10 | Hoàn thành thật, 1 lần/ngày. |
| Hoàn thành bài học | 20 | Mỗi bài một lần, đạt điều kiện hoàn thành hiện có. |
| Vượt qua quiz hoặc bài tập | 30 | Lần đạt đầu tiên. |
| Bonus quiz đạt từ 90% | 10 | Tối đa một lần, gắn với lần đạt đủ điều kiện. |
| Hoàn thành Practice hợp lệ | 40 | Có kết quả đánh giá hợp lệ, trong giới hạn ngày. |
| Practice đạt ngưỡng | 20 | Bonus riêng cho một cuộc gọi hợp lệ. |
| Practice khó đạt chuẩn | 40 | Bonus độ khó nếu đáp ứng rubric. |
| Được reviewer xác nhận đạt | 20 | Mỗi cuộc một lần. |
| Tham dự buổi live | 50 | Có bản ghi attendance hợp lệ. |
| Hoàn thành Daily Mission | 20 | Mỗi nhiệm vụ một lần, có giới hạn. |
| Hoàn thành khóa học | 300 | Mỗi khóa một lần theo rule mặc định. |
| Đạt chứng chỉ | 500 | Mỗi mốc hợp lệ một lần. |
| Đạt mốc kỹ năng được xác minh | 200 | Mỗi kỹ năng và mốc một lần. |
| Hoàn thành Boss Challenge tuần | 150 | Mỗi tuần một lần, có đóng góp đủ điều kiện. |

Các giá trị trên là rule seed ban đầu, không phải kết quả cân bằng game economy cuối cùng.

Admin được chỉnh sửa trong giới hạn hệ thống cho phép.

Không thưởng EXP cho:

- Đăng nhập.
- Page view.
- Thời gian mở tab.
- Click vào vật thể.
- Lượt thích.
- Kudos.
- Ghé thăm bàn.
- Mua sắm.
- Để avatar online.
- Cuộc gọi lỗi, bỏ dở hoặc không đủ điều kiện.
- Hành vi lặp lại bất thường để farm EXP.

## 7.2. Level curve

Mặc định có 30 Office Level.

EXP cần để đi từ cấp L sang L+1:

`Math.round((100 * Math.pow(L, 1.25)) / 10) * 10`

Level khởi đầu là 1 tại 0 EXP.

Tổng EXP để đạt một level phải được tính từ tổng các khoảng EXP trước đó.

Không hardcode bảng ngưỡng EXP độc lập với công thức.

Viết thành pure function, có unit test cho boundary, rounding, max level và nhiều lần level-up trong một sự kiện.

Khi đạt level tối đa, EXP hợp lệ vẫn tiếp tục được ghi nhận, nhưng không tự phát sinh phần thưởng level-up vượt giới hạn.

Cấu hình level curve phải được version hóa.

Không tự thay curve khiến người dùng đang có level cao bị giảm level.

## 7.3. Office Rank

| Office Rank | Level | Workspace unlock | Ô trang trí |
|---|---|---|---:|
| Tân binh | 1–5 | Starter Desk | 6 |
| Agent | 6–10 | Cozy Desk | 10 |
| Agent Bạc | 11–15 | Dual Monitor Setup | 14 |
| Agent Vàng | 16–20 | Corner Workspace | 18 |
| Senior | 21–25 | Premium Studio | 22 |
| Master | 26–30 | Signature Workspace | 26 |

Bàn khởi đầu vẫn phải đẹp, không được cố tình làm xấu để ép người dùng cày level.

Khi lên rank, người dùng mở khóa template và vùng trang trí mới. Không bắt buộc thay bàn hiện tại.

Danh hiệu Coach hoặc Mentor là thành tích riêng, cần bằng chứng hoặc điều kiện được admin xác nhận. Không tự cấp chỉ vì đạt Level 30.

Office Rank không quyết định quyền truy cập đào tạo bắt buộc, quyền quản lý hoặc vị trí thật trong doanh nghiệp.

## 7.4. Level-up rewards

Khi lên cấp:

- Thưởng Coin bằng `50 × level mới`, mặc định có thể cấu hình.
- Mở khóa một món đồ, màu sắc, emote hoặc template theo reward table.
- Ghi nhận sự kiện level-up.
- Hiển thị celebration.
- Tùy chọn chia sẻ thành tích với đồng nghiệp.

Nếu tăng nhiều cấp cùng lúc, xử lý đầy đủ phần thưởng của từng cấp, không bỏ qua và không cấp trùng.

---

# 8. Coin Economy

Coin là đơn vị tiền ảo nội bộ chỉ phục vụ trải nghiệm MP Office.

Không quy đổi thành tiền thật, không nạp tiền, không dùng để mua đặc quyền nhân sự hoặc lợi thế trong chấm điểm.

## 8.1. Coin Faucet

Nguồn phát hành Coin:

- Phần thưởng từ hoạt động học tập hợp lệ.
- Mặc định bằng 50% EXP đủ điều kiện, làm tròn xuống.
- Phần thưởng level-up.
- Nhiệm vụ học tập ngày, tuần và theo mùa.
- Thử thách nghiệp vụ.
- Giải đấu tự nguyện dựa trên hoạt động học tập hợp lệ.
- Các mốc thành tựu được cấu hình.

Phải phân biệt rõ reward nào đã bao gồm Coin và reward nào có bonus riêng để tránh cộng trùng.

Không cấp Coin trực tiếp từ lượt thích, bình chọn, kudos, lượt ghé thăm hoặc các hoạt động xã hội dễ bị thao túng.

## 8.2. Coin Sink

Nơi sử dụng Coin:

- Mua vật phẩm trang trí.
- Mua theme.
- Mua trang phục.
- Mua thú cưng.
- Mua hiệu ứng.
- Mua vật phẩm để tặng.
- Góp trang trí khu đội ở giai đoạn sau.
- Đổi biến thể hoặc mở thêm preset nếu phù hợp.

MVP chưa cần resale hoặc team fund.

Nếu triển khai bán lại, chỉ hoàn tối đa 30% giá Coin thực trả, không dựa trên giá hiện tại.

Vật phẩm miễn phí, vật phẩm thành tích, đồ được tặng và đồ không được phép giao dịch không được bán để kiếm Coin.

Không có cơ chế kiếm lợi nhuận bằng mua đi bán lại giữa người chơi.

## 8.3. Economy Balance

Thiết kế economy theo nguyên tắc:

- Người mới có thể kiếm được món đồ đầu tiên trong một phiên học ngắn.
- Sau tuần đầu tiên, người dùng tích cực có thể tạo ra một bàn làm việc mang dấu ấn cá nhân.
- Vật phẩm premium cần tích lũy dài hơn.
- Không biến việc học thành cày điểm vô hạn.
- Luôn có vật phẩm giá thấp để người mới lựa chọn.
- Không buộc người dùng tiêu Coin.
- Không làm giảm giá trị thành tựu nghề nghiệp.
- Không sử dụng scarcity hoặc FOMO gây áp lực học ngoài giờ.

Tạo công cụ simulation hoặc test fixture mô phỏng các nhóm hành vi học tập trong 7, 30 và 90 ngày.

Theo dõi Coin phát hành, Coin tiêu, số dư, thời gian mua vật phẩm đầu tiên, tỷ lệ sở hữu và các nguồn phát hành chiếm tỷ trọng lớn.

Tỷ lệ tiêu/kiếm 70–90% chỉ là giả thuyết cân bằng tham khảo, không phải KPI cứng cần ép người dùng đạt.

---

# 9. MP Shop, Inventory và Collection

## 9.1. Item Catalog

Mỗi vật phẩm có tối thiểu:

- ID ổn định.
- Tên và mô tả đa ngôn ngữ.
- Loại vật phẩm.
- Rarity.
- Giá Coin.
- Level hoặc rank yêu cầu.
- Điều kiện kỹ năng, nếu có.
- Điều kiện thành tích, nếu có.
- Bộ sưu tập.
- Mùa, nếu có.
- Khoảng thời gian khả dụng.
- Trạng thái publication.
- Asset reference và thumbnail.
- Placement zone.
- Footprint trên lưới.
- Variants.
- Quyền gift, resale hoặc trade-in.
- Thông tin nguồn và giấy phép asset.

## 9.2. Item Categories

| Loại | Ví dụ |
|---|---|
| Desk Decor | Cây, đèn, sách, figure, khung ảnh. |
| Electronics | Màn hình, bàn phím, chuột, headset. |
| Furniture | Bàn, ghế, tủ, kệ. |
| Wall Decor | Tranh, poster, đồng hồ, pegboard. |
| Floor Decor | Thảm, cây lớn, đèn đứng. |
| Room Theme | Màu tường, sàn, cửa sổ, vật liệu. |
| Avatar | Tóc, áo, phụ kiện, khung tên. |
| Pet | Mèo, chó, cá, chim hoặc robot nhỏ. |
| Effects | Ánh sáng, emote, animation. |
| Trophy | Chứng chỉ và thành tích. |
| Skill Item | Vật phẩm đại diện cho năng lực đã được xác minh. |

## 9.3. Rarity

| Hạng | Giá tham khảo |
|---|---:|
| Common | 50–150 Coin |
| Uncommon | 200–500 Coin |
| Rare | 600–1.500 Coin |
| Epic | 1.500–3.000 Coin |
| Legendary | 3.000–5.000 Coin |
| Seasonal | Tùy collection |
| Achievement Exclusive | Không bán |

Rarity chỉ phản ánh thiết kế game economy hoặc độ đặc biệt của vật phẩm, không phải đánh giá con người.

Các món đồ hiếm nhất về mặt năng lực phải được mở khóa bằng thành tích chứ không chỉ bằng Coin.

## 9.4. Shop Experience

Cửa hàng có:

- Featured Collection.
- Danh mục thường trực.
- Bộ sưu tập theo theme.
- Kệ xoay vòng theo lịch cấu hình.
- Seasonal Collection.
- Tìm kiếm.
- Filter theo loại, rarity, giá và trạng thái sở hữu.
- Wishlist.
- Preview 2D và 3D.
- Try before buy.
- Trạng thái Owned, Available và Locked.
- Điều kiện mở khóa hiển thị rõ.
- Số Coin còn thiếu nếu chưa đủ.

Khi mua, hiển thị giá cuối cùng và vật phẩm nhận được trước khi xác nhận.

Không có hộp quà ngẫu nhiên, vòng quay may mắn hoặc cơ chế gambling.

## 9.5. Collection Book

Mỗi bộ sưu tập có:

- Danh sách món đã sở hữu.
- Danh sách món chưa sở hữu.
- Tiến độ hoàn thành.
- Phần thưởng hoàn thành bộ sưu tập nếu được cấu hình.
- Lịch sử mở khóa.

Không tính vật phẩm không còn khả dụng là điều kiện bắt buộc khiến bộ sưu tập vĩnh viễn không thể hoàn thành.

---

# 10. Workspace Editor

Xây dựng trình sắp xếp có cảm giác tương tự game trang trí nội thất.

## 10.1. Chức năng

- Chuyển từ View Mode sang Edit Mode.
- Camera chuyển tới góc chỉnh sửa.
- Hiển thị lưới theo vùng.
- Kéo-thả vật phẩm từ inventory.
- Snap-to-grid.
- Xoay 90 độ.
- Đổi biến thể màu.
- Di chuyển.
- Cất vật phẩm về kho.
- Undo/redo.
- Preview trước khi lưu.
- Save và cancel.
- Reset về template mặc định.
- Lưu tối đa 3 preset ở cấu hình ban đầu.

## 10.2. Placement Rules

Hỗ trợ:

- Vùng mặt bàn.
- Vùng tường.
- Vùng sàn.
- Vị trí gắn vật chức năng.
- Vị trí cố định cho một số thiết bị.
- Footprint nhiều ô.
- Collision detection.
- Reserved slots.
- Giới hạn theo template và rank.

Không cho phép đặt vật phẩm chưa sở hữu, vượt vùng, chồng lấn, vượt số lượng hoặc thay đổi reserved slot trái phép.

Frontend hỗ trợ preview và validation tức thời.

Backend phải xác thực lại toàn bộ layout trước khi lưu.

Không tin dữ liệu vị trí hoặc quyền sở hữu gửi từ client.

## 10.3. Layout Data

Layout là dữ liệu có cấu trúc, độc lập với renderer:

- Template.
- Placement zone.
- Grid coordinates.
- Rotation.
- Item instance hoặc inventory reference.
- Variant.
- Schema version.
- Revision.

Dữ liệu layout dùng chung cho 3D renderer và 2D renderer.

Có cơ chế migration layout khi thay đổi template hoặc asset footprint.

Dùng revision hoặc optimistic concurrency để tránh mất thay đổi khi nhiều tab cùng chỉnh sửa.

---

# 11. Avatar, Pet và Personal Identity

## 11.1. Avatar

Avatar dạng stylized chibi hoặc stylized low-poly, có cảm giác trưởng thành và thân thiện.

Bộ cơ bản miễn phí phải đủ lựa chọn để người dùng tạo nhân vật theo sở thích.

Tùy biến:

- Dáng nhân vật.
- Màu da.
- Kiểu tóc.
- Khuôn mặt.
- Áo.
- Phụ kiện đầu.
- Phụ kiện tay hoặc lưng.
- Khung tên.
- Emote.

Không yêu cầu người dùng cung cấp ảnh mặt hoặc dữ liệu sinh trắc học.

Các đặc điểm cơ bản của avatar không được gắn với rank cao hơn hoặc giá trị con người.

## 11.2. Animation States

Hỗ trợ dần:

- Idle.
- Sitting.
- Typing.
- Listening.
- Thinking.
- Celebrating.
- Waving.
- Walking.
- Resting.

Không cần triển khai hệ thống đi bộ tự do và pathfinding trong MVP.

## 11.3. Pet System

Thú cưng là yếu tố tạo cảm giác gắn bó với không gian.

Ví dụ:

- Office Cat.
- Shiba.
- Goldfish.
- Mini Robot.
- Floating Cloud.

Pet có idle animation và emote đơn giản.

Có thể mở khóa phụ kiện hoặc animation qua tiến trình học tập.

Pet không đói, không chết, không bỏ đi và không bị phạt khi người dùng nghỉ học.

Không sử dụng cơ chế gây cảm giác tội lỗi để ép quay lại ứng dụng.

---

# 12. Daily Missions và Adaptive Learning

Đây là một trong những tính năng quan trọng nhất để MP Office trở thành LXP thực sự.

Không chỉ tạo nhiệm vụ ngẫu nhiên kiểu hoàn thành ba bài học mỗi ngày.

Mỗi nhân viên cần một lộ trình phù hợp với năng lực và mục tiêu của họ.

## 12.1. Mission Types

- Daily Mission.
- Weekly Mission.
- Assigned Mission.
- Skill Mission.
- Career Mission.
- Review Mission.
- Team Mission.
- Boss Challenge.
- Seasonal Mission.
- Achievement Mission.

## 12.2. Personalization Engine

Tận dụng dữ liệu đã có:

- Vị trí công việc hiện tại.
- Vị trí nghề nghiệp mục tiêu.
- Kỹ năng cốt lõi.
- Mức kỹ năng hiện tại.
- Mức mục tiêu.
- Skill evidence.
- Độ mới của bằng chứng.
- Lịch sử Practice.
- Lỗi thường gặp trong feedback.
- Bài luyện được giao.
- Khóa học liên quan đến kỹ năng.
- Nội dung cần ôn tập.
- Tiến độ chương trình đào tạo.
- Lịch và thời gian đào tạo khả dụng nếu được cấu hình.

Ưu tiên tái sử dụng logic recommendation hiện có trong Skill Journey và Practice Home.

Không gọi LLM cho mọi lần mở dashboard nếu recommendation có thể tính bằng deterministic rules.

## 12.3. Mission Priority

Ưu tiên theo thứ tự:

1. Đào tạo bắt buộc hoặc bài luyện được giao sắp đến hạn.
2. Khoảng trống kỹ năng cốt lõi.
3. Lỗi nghiêm trọng cần sửa.
4. Kỹ năng hoặc kiến thức đến kỳ ôn tập.
5. Kỹ năng phục vụ vị trí mục tiêu.
6. Khám phá kỹ năng bổ sung.

Không để quest gamification làm lu mờ nhiệm vụ đào tạo bắt buộc.

## 12.4. Daily Plan

Mỗi ngày đề xuất khoảng 3 nhiệm vụ ngắn.

Ví dụ với một nhân viên telesale:

- Ôn tập 5 câu hỏi kiến thức sản phẩm — 2 phút.
- Luyện tình huống khách hàng từ chối vì giá — 5 phút.
- Xem lại một lỗi trong cuộc gọi trước — 3 phút.

Hiển thị:

- Tên nhiệm vụ.
- Lý do được đề xuất.
- Kỹ năng liên quan.
- Thời gian ước tính.
- Phần thưởng.
- Trạng thái.
- Nút bắt đầu.
- Điều kiện hoàn thành.

Người dùng được đổi nhiệm vụ tự chọn hoặc đánh dấu nội dung không phù hợp, nhưng không tự bỏ qua nghĩa vụ đào tạo bắt buộc.

## 12.5. Microlearning

Xây dựng experience layer cho nội dung 1–5 phút:

- Flashcard.
- Một câu hỏi nghiệp vụ.
- Một tình huống chọn cách xử lý.
- Một đoạn hội thoại cần sửa.
- Một lỗi thường gặp.
- Một nội dung SOP quan trọng.
- Một bài ôn kiến thức sản phẩm.

Ưu tiên tái sử dụng lesson, exercise, question type và content hiện có.

Không tạo thêm một hệ thống quản lý nội dung song song nếu chưa cần thiết.

## 12.6. Spaced Repetition

Tạo hàng đợi ôn tập dựa trên kết quả trả lời và lịch sử ghi nhớ.

Có thể bắt đầu bằng lịch ôn đơn giản, deterministic, chẳng hạn các khoảng 1, 3, 7, 14 và 30 ngày, sau đó điều chỉnh dựa trên chất lượng trả lời.

Trả lời sai đưa nội dung về khoảng ôn ngắn phù hợp.

Không đánh đồng nhớ kiến thức với đạt năng lực thực hành.

Mọi nội dung nghiệp vụ do AI tạo hoặc biến đổi phải dựa trên nguồn được phê duyệt, có version và quy trình review phù hợp.

## 12.7. Streak

Streak chỉ tính ngày có hoạt động học tập thật.

Không tính login hoặc page view.

Mặc định có ngày nghỉ được bảo vệ; hỗ trợ cấu hình theo lịch làm việc hoặc ca trực thay vì giả định mọi nhân viên nghỉ cuối tuần.

Cây streak không chết khi gián đoạn.

Có thể hiển thị:

- Chuỗi hiện tại.
- Chuỗi dài nhất.
- Số ngày học trong tuần.
- Tổng ngày học.
- Giai đoạn phát triển của cây.

Ưu tiên ghi nhận sự trở lại thay vì gây áp lực vì mất streak.

---

# 13. MP Buddy — AI Learning Coach

MP Buddy là trợ lý huấn luyện cá nhân xuất hiện trong không gian MP Office.

MP Buddy không chỉ là chatbot hỏi đáp thông thường.

Nhiệm vụ của MP Buddy:

- Giải thích kỹ năng cần cải thiện.
- Đề xuất bài học phù hợp.
- Đề xuất kịch bản Practice.
- Tổng hợp feedback từ những lần luyện trước.
- Giúp người học hiểu lỗi của mình.
- Gợi ý câu nói tốt hơn dựa trên rubric.
- Giải thích lộ trình nghề nghiệp.
- Hỗ trợ phản tư sau khi luyện tập.
- Đề xuất nội dung ôn tập.

Ví dụ:

“Hôm qua bạn đã xử lý phản đối về giá tốt hơn. Tuy nhiên, phần khai thác nhu cầu vẫn chưa đạt mức mục tiêu. Hôm nay hãy thử một tình huống ngắn tập trung vào kỹ năng này.”

MP Buddy phải có CTA dẫn đến hành động cụ thể, không chỉ đưa ra lời khuyên chung chung.

## 13.1. AI Grounding

Khi trả lời về kiến thức nghiệp vụ:

- Ưu tiên tài liệu và khóa học được doanh nghiệp phê duyệt.
- Hiển thị nguồn tham khảo nếu có.
- Tôn trọng quyền truy cập tài liệu.
- Không bịa chính sách, giá sản phẩm hoặc quy trình.
- Nêu rõ khi thiếu thông tin.
- Không tự sửa rubric, điểm số hoặc kết quả đánh giá.

Tái sử dụng AI Assistant và knowledge infrastructure hiện có nếu phù hợp.

Nếu Knowledge Base mới ở trạng thái PRD, không giả định RAG đã triển khai.

MVP có thể sử dụng dữ liệu có cấu trúc và recommendation engine để xây dựng coach experience, chưa cần thêm một AI agent phức tạp.

---

# 14. Career RPG và Skill Tree

Skill Tree là giao diện trực quan hóa hệ thống kỹ năng và Career Journey hiện có.

Không phải một hệ thống điểm kỹ năng ảo độc lập.

## 14.1. Career Paths

Ví dụ hướng nghề nghiệp:

- Customer Hero — chuyên gia CSKH.
- Sales Master — chuyên gia telesale.
- Tech Specialist — chuyên gia hỗ trợ kỹ thuật.
- Quality Guardian — chuyên gia QA.
- Team Captain — trưởng nhóm.
- Coach — người hướng dẫn đào tạo.

Danh sách thật phải lấy từ hệ thống Job Role hoặc cấu hình được quản lý.

Không hardcode giả định đây là toàn bộ cơ cấu nhân sự MPT.

## 14.2. Skill Tree

Mỗi node liên kết tới skill ID thật.

Hiển thị:

- Tên kỹ năng.
- Mức hiện tại.
- Mức mục tiêu.
- Trạng thái xác minh.
- Nguồn đánh giá.
- Bằng chứng gần nhất.
- Điều kiện tiên quyết nếu có.
- Bài học liên quan.
- Kịch bản Practice liên quan.
- Next Best Action.
- Thời điểm cần làm mới bằng chứng nếu hệ thống có hỗ trợ.

Tái sử dụng thang 4 mức và logic đánh giá kỹ năng hiện tại sau khi xác minh code.

Không tự nâng kỹ năng vì hoàn thành nhiều nhiệm vụ hoặc kiếm đủ EXP.

## 14.3. Skill Passport

Xây dựng hồ sơ năng lực cá nhân:

- Kỹ năng đã được xác minh.
- Mức độ sẵn sàng cho vị trí hiện tại.
- Mức độ sẵn sàng cho vị trí mục tiêu.
- Chứng chỉ.
- Bằng chứng luyện tập.
- Tiến trình cải thiện.
- Achievement.
- Nội dung còn cần phát triển.

Office Level và Career Readiness phải được trình bày tách biệt.

## 14.4. Skill Items

Các kỹ năng có thể liên kết với vật phẩm đặc biệt.

Ví dụ:

- Golden Headset: kỹ năng xử lý tình huống.
- Empathy Crystal: kỹ năng đồng cảm.
- Sales Compass: khai thác nhu cầu.
- Negotiation Trophy: xử lý từ chối.
- Knowledge Orb: kiến thức sản phẩm.
- Quality Shield: tuân thủ nghiệp vụ.

Khi kỹ năng đạt mức 3 hoặc 4 bằng nguồn đánh giá đủ điều kiện, cấp vật phẩm tương ứng đúng một lần.

Không cấp vật phẩm năng lực chỉ dựa trên tự đánh giá nếu hệ thống không coi đó là nguồn xác minh.

Không thu hồi vật phẩm đã đạt khi bằng chứng năng lực hết hạn.

Có thể hiển thị dấu hiệu cần ôn tập, nhưng phải dựa vào trạng thái hiệu lực bằng chứng hiện có, không áp dụng tùy tiện mốc 30 ngày cho mọi kỹ năng.

---

# 15. AI Simulation Arena

Tận dụng module Practice đang có. Không viết lại hệ thống cuộc gọi AI, ghi âm, transcript hoặc chấm điểm.

Mở rộng lớp trải nghiệm và gameplay bên trên Practice.

## 15.1. Simulation Modes

**Training Mode**

Luyện một kỹ năng cụ thể, cho phép xem hướng dẫn và thực hiện lại.

**Daily Call**

Một cuộc gọi được đề xuất mỗi ngày dựa trên skill gap.

**Challenge Mode**

Kịch bản có độ khó cao hơn, tiêu chuẩn đạt rõ ràng.

**Boss Challenge**

Tình huống tổng hợp nhiều kỹ năng, có phần thưởng đặc biệt.

**Friendly Duel**

Hai nhân viên tự nguyện thực hiện cùng một kịch bản để học hỏi.

**Virtual Shift**

Mô phỏng một ca làm việc gồm nhiều tình huống liên tiếp, tra cứu SOP, xử lý thông tin và ticket giả lập.

Virtual Shift là tính năng nâng cao, không phải yêu cầu MVP.

## 15.2. Daily Call

Tận dụng Skill Journey và Practice recommendations:

1. Tìm kỹ năng cốt lõi chưa đạt mức mục tiêu.
2. Xét bằng chứng, độ mới, bài được giao và lịch sử luyện.
3. Chọn kịch bản có skill mapping phù hợp.
4. Chọn độ khó phù hợp năng lực hiện tại.
5. Tránh đề xuất lặp lại quá nhiều tình huống vừa vượt qua.

Hiển thị cuộc gọi trên headset hoặc điện thoại tại My Desk.

Khi người dùng click, chuyển đến màn hình Practice thật.

## 15.3. Boss Challenge

Boss Challenge là thử thách nghiệp vụ, không phải coi khách hàng là kẻ thù.

Ví dụ:

- Khách hàng yêu cầu hủy dịch vụ sau nhiều lần khiếu nại.
- Khách hàng từ chối vì giá.
- Khách hàng có nhiều nhu cầu nhưng chưa xác định được sản phẩm phù hợp.
- Khách hàng hiểu sai chính sách.
- Tình huống cần xác minh thông tin và bảo mật.

Mỗi thử thách có:

- Scenario reference.
- Rubric version.
- Difficulty.
- Skills assessed.
- Pass conditions.
- Critical failure conditions nếu có.
- Reward.
- Attempt policy.
- Learning resources.

Chỉ đạt khi kết quả đáp ứng tiêu chuẩn Practice đã cấu hình.

Không suy ra đạt hay không dựa trên level game.

## 15.4. Feedback-to-Learning Loop

Sau cuộc gọi:

1. Hiển thị kết quả Practice thật.
2. Tóm tắt điểm mạnh.
3. Chỉ ra tối đa một số lỗi ưu tiên.
4. Liên kết lỗi với kỹ năng.
5. Đề xuất nội dung học ngắn.
6. Đề xuất câu trả lời tốt hơn có căn cứ.
7. Đề xuất lần luyện tiếp theo.
8. Ghi nhận tiến trình và phần thưởng hợp lệ.

Nếu AI đánh giá chưa hoàn tất, UI hiển thị pending, không cấp điểm đạt trước.

Nếu reviewer điều chỉnh kết quả, sử dụng quy tắc nguồn đánh giá hiện có và xử lý reward theo policy rõ ràng.

Không cấp lặp thưởng vì regrade cùng một cuộc gọi.

## 15.5. Practice Safety

Điểm luyện tập là dữ liệu học tập.

Không tạo cơ chế đánh giá nhân sự, kỷ luật, giảm lương hoặc xếp loại lao động mới từ điểm game hoặc AI Practice.

Giữ nguyên các quyền xem và quy trình review hiện có của module Practice.

Dữ liệu chi tiết không tự động xuất hiện công khai trên bàn hoặc leaderboard.

---

# 16. Achievements, Seasons và Long-term Engagement

## 16.1. Achievements

Các nhóm thành tích:

- Learning Achievement.
- Practice Achievement.
- Improvement Achievement.
- Skill Mastery.
- Consistency Achievement.
- Collection Achievement.
- Team Achievement.
- Mentorship Achievement.
- Seasonal Achievement.

Ví dụ:

- First Call.
- First Certificate.
- De-escalation Master.
- Objection Handler.
- Product Expert.
- Comeback Agent.
- Personal Best.
- Helpful Mentor.
- Complete Collection.

Achievement theo năng lực cần có bằng chứng hoặc event nghiệp vụ tương ứng.

Achievement về trang trí hoặc hoạt động xã hội có thể tồn tại dưới dạng cosmetic, nhưng không cấp EXP hoặc Coin chỉ vì tương tác xã hội.

## 16.2. Seasonal Experience

Mỗi mùa có thể gồm:

- Chủ đề.
- Bộ vật phẩm.
- Nhiệm vụ học tập.
- Thử thách nghiệp vụ.
- Tiến trình mùa.
- Thành tích.
- Trang trí môi trường.

Ví dụ:

- Customer Excellence Month.
- Sales Mastery Season.
- Product Knowledge Festival.
- Tết tại MP Office.
- Quality & Compliance Week.

Không có paid season pass.

Không reset EXP, Coin hoặc đồ đã sở hữu khi mùa kết thúc.

Các item theo mùa có thể quay lại theo cấu hình để tránh áp lực FOMO.

---

# 17. Social Experience và ganh đua lành mạnh

MP Office cần tạo cảm giác đồng nghiệp cùng phát triển, không phải một hệ thống giám sát nhân viên.

## 17.1. Team Office

Hiển thị các bàn đã được phép chia sẻ trong đội.

Quy mô ban đầu khoảng 10–20 bàn mỗi khu, có thể cấu hình.

Tái sử dụng cấu trúc nhân viên, department, team hoặc group hiện có nếu phù hợp.

Nếu cần bảng team mới, phải giải thích tại sao các entity hiện có không đáp ứng được.

Không sử dụng group khóa học như team nhân sự nếu hai khái niệm không tương đương.

## 17.2. Desk Visit

Người dùng có thể:

- Ghé thăm bàn.
- Xem avatar và vật phẩm được chia sẻ.
- Thả thích.
- Để note kudos.
- Gửi emote.
- Xem thành tựu công khai tự nguyện.
- Tặng vật phẩm trong giai đoạn sau.

Like mỗi bàn tối đa một lần mỗi ngày.

Không self-like.

Không thưởng Coin từ lượt thích.

Kudos có giới hạn tần suất, moderation, báo cáo và chức năng xóa phù hợp.

Không hiển thị transcript, recording hoặc thống kê luyện tập nếu chưa có quyền.

## 17.3. Presence

Presence là trải nghiệm xã hội tự nguyện, không phải theo dõi thời gian làm việc.

Các trạng thái đơn giản:

- Available.
- Learning.
- Practicing.
- Away.
- Private.

Presence có thể tắt.

Không lưu lịch sử trạng thái chi tiết chỉ để giám sát nhân viên.

Không hiển thị chính xác người dùng đã offline bao lâu.

MVP ưu tiên ghé thăm bàn bất đồng bộ. Chỉ triển khai realtime presence sau khi social experience cơ bản hoạt động tốt.

## 17.4. Weekly League

Giải đấu tự nguyện theo nhóm nhỏ có trình độ tương đương.

- Khoảng 10 người mỗi nhóm.
- Xếp theo EXP đủ điều kiện kiếm được trong tuần.
- Không tính nguồn EXP không phù hợp.
- Có giới hạn hoạt động lặp.
- Cân nhắc vị trí công việc và cơ hội học tập tương đương.
- Hiển thị top 3, vị trí của chính mình và một số người lân cận.
- Không hiển thị danh sách cuối bảng.
- Không leaderboard cá nhân toàn công ty.
- Cho phép ẩn hoặc rời giải đấu.
- Không trừ EXP vì thua.
- Không buộc tham gia.

Thưởng mang tính tượng trưng hoặc Coin đã cấu hình cho các thành tựu học tập đủ điều kiện.

Tie-breaker phải deterministic và được công bố.

## 17.5. Team Challenge

Admin có thể tạo mục tiêu học tập chung:

- Luyện một nhóm tình huống.
- Nâng cao kiến thức sản phẩm.
- Hoàn thành các bài đào tạo.
- Đạt một số mốc kỹ năng.
- Vượt qua Boss Challenge tuần.

Ưu tiên contribution theo số thành viên đóng góp hợp lệ và chất lượng hoạt động.

Không để một người lặp hàng trăm lần thay toàn đội.

Không công khai ai chưa đóng góp theo cách gây bêu tên hoặc áp lực.

## 17.6. Hall of Fame

Ghi nhận nhiều dạng thành tựu:

- Tiến bộ cá nhân.
- Kỹ năng mới được xác minh.
- Thử thách nghiệp vụ.
- Tinh thần hỗ trợ đồng nghiệp.
- Thiết kế bàn đẹp.
- Bộ sưu tập.
- Sự trở lại sau gián đoạn.

Không chỉ vinh danh người có nhiều EXP nhất.

Việc xuất hiện trong Hall of Fame phải phù hợp với thiết lập quyền riêng tư.

## 17.7. Friendly Duel

Hai người đồng ý tham gia cùng một kịch bản Practice.

- Cùng scenario version và rubric version.
- Cùng điều kiện hỗ trợ.
- Cùng quy tắc tính lần thử.
- So sánh trên kết quả đã xác định.
- Không trừ phần thưởng khi thua.
- Không đặt cược Coin.
- Giới hạn phần thưởng và tần suất.

Phải xử lý hết hạn, từ chối, hủy và trường hợp cuộc gọi lỗi.

---

# 18. Admin Experience

Admin cần có một khu vực quản trị MP Office phù hợp design system hiện có.

## 18.1. Feature Controls

- Bật/tắt MP Office.
- Bật/tắt theo nhóm được phép.
- EXP và Level.
- Coin.
- Shop.
- Avatar.
- Workspace 3D.
- Daily Missions.
- Skill Items.
- Team Office.
- League.
- Kudos.
- Gifts.
- Seasons.
- Presence.

Master switch và precedence giữa các feature flag phải rõ ràng.

Mặc định tắt cho đến khi admin bật.

Khi tắt:

- LMS hoạt động bình thường.
- Không mất dữ liệu workspace và inventory.
- Không phát sinh reward mới ngoài phạm vi policy đang có hiệu lực.
- Không ảnh hưởng grade, certificate và compliance status.

Không backfill EXP cho hoạt động trước thời điểm feature được bật.

## 18.2. Game Configuration

Admin có thể:

- Cấu hình reward rules.
- Điều chỉnh EXP.
- Điều chỉnh tỷ lệ Coin.
- Đặt daily cap.
- Cấu hình level rewards.
- Quản lý item catalog.
- Quản lý theme.
- Quản lý shop rotation.
- Tạo achievement.
- Tạo mission template.
- Tạo mùa.
- Tạo Team Challenge và Boss Challenge.

Mọi thay đổi có ảnh hưởng đến economy phải được audit và version hóa.

Cấu hình mới áp dụng từ thời điểm hiệu lực.

Không tự động tính lại toàn bộ lịch sử EXP và Coin theo luật mới.

Reconciliation dùng để sửa sai lệch kỹ thuật, không phải để áp dụng luật mới hồi tố.

## 18.3. Learning Experience Analytics

Tạo các báo cáo phù hợp:

- Weekly Active Learners dựa trên hành vi học.
- Mission completion.
- Tỷ lệ bắt đầu và hoàn thành Practice.
- Tỷ lệ cải thiện kỹ năng.
- Skill gap.
- Role readiness.
- Time to competency.
- Learning retention.
- Tỷ lệ hoàn thành nội dung khắc phục lỗi.
- Tỷ lệ quay lại học.

## 18.4. Economy Analytics

- Tổng Coin phát hành.
- Tổng Coin đã tiêu.
- Faucet theo nguồn.
- Sink theo loại.
- Phân phối số dư.
- Tỷ lệ mua vật phẩm.
- Thời gian mua món đầu tiên.
- Vật phẩm phổ biến.
- Tỷ lệ sử dụng Office Mode và Classic Mode.
- Tỷ lệ người dùng tùy biến bàn.

Không biến analytics game thành hệ thống xếp hạng năng suất lao động.

---

# 19. Kiến trúc kỹ thuật

Kiến trúc đề xuất:

Frontend Experience Layer → LXP API → Game Engine / Workspace Engine / Mission Engine → Existing LMS, Practice và Skill Services → Domain Events / Background Jobs → PostgreSQL, Redis và Asset Storage.

Ưu tiên modular monolith theo kiến trúc hiện có.

Không tách thành microservices chỉ vì có nhiều domain.

## 19.1. Frontend Modules

Đề xuất tổ chức trong `apps/dashboard/src/lib/features/`:

- `office/`
  - `scene/`
  - `assets/`
  - `camera/`
  - `components/`
  - `hotspots/`
  - `editor/`
  - `avatar/`
  - `stores/`
  - `renderer-2d/`
- `gamification/`
- `missions/`
- `rewards/`
- `shop/`
- `collections/`
- `career/`
- `office-admin/`

Điều chỉnh theo convention thực tế.

Tái sử dụng component, store, API client, error handling, localization và permission utilities hiện có.

## 19.2. Backend Domains

**Gamification**

EXP, Level, Rank, reward rules, achievements.

**Wallet & Shop**

Coin ledger, balance, catalog, purchase, inventory, gifting.

**Workspace**

Template, placement, layout, loadout, asset manifest.

**Missions**

Definition, assignment, personalization, progress, completion.

**Office Social**

Visibility, visit, kudos, moderation, presence.

**Events & Seasons**

League, team challenge, season, hall of fame.

Mỗi domain có ranh giới rõ ràng và test phù hợp.

Không chia module quá nhỏ gây phức tạp không cần thiết.

## 19.3. Database Model

Đây là danh sách entity khái niệm, không bắt buộc giữ nguyên tên.

Đối chiếu schema hiện tại và Gamification PRD trước khi tạo bảng.

Core:

- `gamification_config`
- `reward_rule_version`
- `learner_xp_event`
- `learner_game_profile`
- `learner_coin_transaction`
- `learner_wallet`
- `learning_event_outbox`
- `level_reward`
- `achievement_definition`
- `learner_achievement`

Workspace:

- `workspace_template`
- `asset_manifest`
- `item_catalog`
- `item_collection`
- `learner_inventory`
- `learner_workspace`
- `workspace_layout`
- `avatar_loadout`
- `shop_rotation`
- `purchase`

Missions:

- `quest_definition`
- `learner_quest`
- `quest_progress_event`
- `review_schedule`

Social và seasonal, triển khai sau:

- `desk_visit`
- `desk_like`
- `kudos_note`
- `gift`
- `feed_event`
- `team_challenge`
- `league`
- `league_member`
- `season`
- `hall_of_fame`
- `friendly_challenge`

Mọi entity phải có scope, foreign key, unique constraint, index và lifecycle rõ ràng.

Tái sử dụng profile, organization, employee, skill, course và practice call ID hiện có.

Không tạo bảng user hoặc skill song song.

---

# 20. Domain Events và Reward Engine

Reward Engine phải là hệ thống nghiệp vụ đáng tin cậy, không phải bộ đếm lưu trên frontend.

## 20.1. Event Contracts

Các event khái niệm:

- `learning.lesson.completed`
- `learning.exercise.passed`
- `learning.course.completed`
- `learning.certificate.issued`
- `learning.session.attended`
- `practice.call.graded`
- `practice.call.reviewed`
- `skill.mastery.verified`
- `mission.completed`
- `achievement.unlocked`
- `office.level.reached`

Xác minh naming và event infrastructure hiện có trước khi triển khai.

Một event tối thiểu chứa:

- Event ID.
- Event type.
- Schema version.
- Organization ID.
- Profile ID.
- Source type.
- Source ID.
- Occurred at.
- Payload nghiệp vụ cần thiết.

Không đưa toàn bộ transcript hoặc recording vào reward event.

## 20.2. Reliability

Ưu tiên transactional outbox hoặc cơ chế durable event handoff tương đương.

Yêu cầu:

- Sự kiện chỉ được phát khi nghiệp vụ nguồn đã commit thành công.
- Không mất reward event nếu API hoặc worker gặp lỗi.
- Worker hỗ trợ retry.
- Consumer idempotent.
- Có dead-letter hoặc trạng thái lỗi có thể xử lý lại.
- Có reconciliation.
- Có log và metric phù hợp.
- Không phụ thuộc PostHog hay client analytics để xác nhận reward.

Không để lỗi gamification làm rollback hoặc gián đoạn việc học hợp lệ.

Không thay đổi module Practice nhiều hơn mức cần thiết để tích hợp sự kiện đáng tin cậy.

## 20.3. Idempotency

Mỗi reward có một business key ổn định, ví dụ kết hợp:

- Organization ID.
- Profile ID.
- Rule ID.
- Source type.
- Source ID.
- Milestone hoặc occurrence key hợp lệ.

Dùng unique constraint trong database, không chỉ kiểm tra tồn tại ở application layer.

Phân biệt:

- Event transport ID.
- Business reward idempotency key.
- Purchase request idempotency key.

Retry cùng một event không cấp thêm EXP, Coin, vật phẩm hoặc level reward.

Rule version không được vô tình tạo một reward mới cho cùng một hoạt động đã được thưởng.

## 20.4. Ledger

EXP và Coin dùng append-only ledger.

Mỗi dòng có:

- Profile.
- Organization.
- Delta hoặc amount.
- Rule.
- Source reference.
- Idempotency key.
- Applied rule version.
- Timestamp.
- Metadata cần thiết.
- Audit reference nếu có.

EXP hợp lệ không bị trừ do hành vi học.

Nếu phát hiện lỗi kỹ thuật hoặc giao dịch sai, sử dụng quy trình correction có phân quyền và audit riêng, không xóa lịch sử hoặc sửa ledger âm thầm.

Coin có thể âm ở dòng giao dịch chi tiêu, nhưng số dư ví không bao giờ âm.

## 20.5. Transactional Purchase

Mua vật phẩm phải diễn ra trong một database transaction:

1. Xác thực người dùng.
2. Kiểm tra feature flag.
3. Kiểm tra item.
4. Kiểm tra giá hiệu lực.
5. Kiểm tra level, kỹ năng và điều kiện sở hữu.
6. Kiểm tra số dư có kiểm soát concurrency.
7. Ghi Coin transaction.
8. Tạo purchase record.
9. Thêm item vào inventory.
10. Commit.

Double-click, concurrent requests hoặc retry không được mua hoặc trừ tiền trùng ngoài ý muốn.

Không chỉ dựa vào việc disable nút mua trên frontend.

## 20.6. Timezone và Scheduler

Mặc định dùng timezone nghiệp vụ được cấu hình, ban đầu có thể là `Asia/Ho_Chi_Minh`.

Lưu timestamp theo chuẩn UTC/timezone-aware.

Daily cap, daily mission, shop rotation, weekly league và season boundary phải có định nghĩa nhất quán.

Scheduled job phải idempotent và có khả năng xử lý khi worker bị gián đoạn.

Không dựa vào đồng hồ hoặc timezone do client tự gửi để xác định reward.

---

# 21. 3D Web Architecture

## 21.1. Công nghệ

Ưu tiên Three.js và Threlte để tích hợp với Svelte 5.

Kiểm tra phiên bản thực tế và compatibility của:

- `three`
- `@threlte/core`
- `@threlte/extras`
- Các GLTF utilities cần thiết.

Không thêm dependency chỉ vì nó xuất hiện trong tài liệu tham khảo.

Không dùng Unity WebGL hoặc game engine nặng nếu Three.js đáp ứng được.

## 21.2. Renderer

- Orthographic camera.
- Scene graph có cấu trúc.
- Asset loading và caching.
- Material reuse.
- Interaction raycasting.
- Object pooling hoặc instancing khi có lợi.
- Render-on-demand.
- Animation lifecycle.
- Resource disposal.
- WebGL capability detection.
- WebGL context loss handling.

SSR chỉ render shell và fallback thích hợp.

Module 3D được lazy-load ở route Office.

Không đưa Three.js vào bundle chung của mọi trang LMS.

## 21.3. Asset Pipeline

Ưu tiên GLB/GLTF.

Có thể sử dụng:

- Asset pack có giấy phép phù hợp, chẳng hạn Kenney.
- Asset CC0 đã xác minh.
- Asset tự thiết kế bằng Blender.
- Asset thương mại đã được cấp quyền sử dụng.

Không tải model trực tiếp từ các game thương mại.

Mỗi asset có manifest chứa:

- Asset key.
- Model URL hoặc local reference.
- Thumbnail.
- Bounds.
- Pivot.
- Scale.
- Footprint.
- Material slots.
- Variant definitions.
- Animation names.
- LOD reference nếu cần.
- License.
- Attribution nếu giấy phép yêu cầu.

Dùng quy ước thống nhất về tỷ lệ, đơn vị, pivot, hướng trục và vị trí gắn phụ kiện.

Có thể dùng Draco, Meshopt, KTX2 hoặc texture atlas khi thực sự giúp giảm kích thước và đã kiểm tra tương thích.

Không bắt buộc mỗi item là một GLB riêng nếu cách tổ chức khác tối ưu hơn.

Không phụ thuộc runtime vào URL asset bên ngoài không kiểm soát.

## 21.4. Performance Budget

Máy tính agent có thể đang chạy CRM, softphone và các công cụ doanh nghiệp khác.

Mục tiêu thử nghiệm:

- Đạt khoảng 30 FPS ổn định trên laptop GPU tích hợp đại diện.
- Hướng tới 60 FPS trên thiết bị đủ mạnh.
- Asset tải ban đầu nhỏ, mục tiêu khoảng 3–5 MB dữ liệu 3D đã nén cho scene MVP, điều chỉnh theo benchmark.
- Hạn chế draw call, texture lớn và dynamic shadow.
- Không có render loop liên tục khi scene không thay đổi.
- Tạm dừng khi tab ẩn.
- Giải phóng tài nguyên khi không cần.
- Tự động giảm chất lượng nếu thiết bị yếu.
- Không ảnh hưởng đáng kể các route LMS ngoài Office.

Không tuyên bố đạt FPS hoặc kích thước bundle nếu chưa đo thực tế.

## 21.5. Graphics Settings

- Auto.
- Low.
- Medium.
- High.
- Classic 2D.

Cho phép tắt shadow, animation, post-processing và pet effects.

Không yêu cầu thiết bị phải hỗ trợ WebGL 2 để truy cập nội dung học tập.

## 21.6. 2D Experience

Classic Mode phải là first-class experience.

Cùng dữ liệu:

- EXP.
- Coin.
- Missions.
- Inventory.
- Workspace layout.
- Avatar.
- Achievement.
- Skill Tree.
- Shop.
- Reward.

Có thể hiển thị bàn bằng sprite, thumbnail hoặc layout 2D.

Không duy trì hai hệ thống economy hay hai nguồn trạng thái khác nhau.

Tự động fallback khi renderer lỗi hoặc thiết bị không hỗ trợ 3D.

---

# 22. Bảo mật, quyền riêng tư và Accessibility

## 22.1. Security

- Authentication và authorization sử dụng middleware hiện có.
- Không tin user ID, organization ID, score, balance, price hoặc reward do client khai báo.
- Kiểm tra ownership và phạm vi truy cập trên server.
- Ngăn IDOR và truy cập xuyên nhóm trái phép.
- Rate limit cho social actions, gifts và purchases.
- Validate mọi input bằng schema dùng chung.
- Sanitize nội dung do người dùng nhập.
- Không render HTML tùy ý từ kudos hoặc tên layout.
- Asset upload phải giới hạn loại file, kích thước và quyền truy cập.
- Không đưa secret hoặc credential vào client, log hoặc repository.

## 22.2. Privacy

Cho phép người dùng kiểm soát:

- Ai thấy bàn làm việc.
- Ai thấy avatar.
- Thành tích nào được chia sẻ.
- Có tham gia league không.
- Có hiển thị presence không.
- Có nhận kudos và quà không.
- Có chia sẻ thống kê Practice không.

Mặc định không công khai dữ liệu nhạy cảm.

Recording, transcript và nội dung QA thật phải tuân theo quyền hiện có.

Không gửi dữ liệu khách hàng thật đến dịch vụ AI hoặc analytics không được phê duyệt.

Ưu tiên tình huống giả lập và dữ liệu đã ẩn danh khi phát triển, demo và kiểm thử.

Không tự mở rộng quyền quản lý nhân viên thông qua tính năng social hoặc game.

## 22.3. Accessibility

- Keyboard navigation.
- Focus visible.
- Accessible labels.
- Screen reader support.
- Contrast phù hợp, hướng tới WCAG 2.2 AA.
- Reduced motion.
- Không dùng màu sắc là tín hiệu duy nhất.
- Hotspot 3D có UI điều hướng tương đương.
- Text tiếng Việt không bị cắt hoặc tràn.
- Touch target phù hợp.
- Có chế độ 2D đầy đủ.

Người không sử dụng được cảnh 3D vẫn phải sử dụng được toàn bộ chức năng học và reward.

---

# 23. API Design

Thiết kế endpoint theo convention hiện có của Hono RPC và repo.

Các nhóm API khái niệm:

- Office overview.
- Workspace get/update.
- Workspace template.
- Inventory list.
- Shop catalog.
- Purchase.
- Avatar loadout.
- Game profile.
- XP history.
- Coin history.
- Daily missions.
- Mission progress.
- Achievement.
- Career journey integration.
- Desk visibility.
- Desk visit và kudos.
- Admin settings.
- Reward rules.
- Item catalog management.

Office overview nên tổng hợp dữ liệu nhẹ cần để hiển thị trang chủ:

- Profile.
- Current level.
- Current XP.
- Next level threshold.
- Wallet.
- Workspace revision.
- Mission summary.
- Practice recommendation.
- Notification indicators.
- Feature capabilities.

Không tạo hàng chục request tuần tự cho lần tải My Desk.

Không đưa toàn bộ catalog, transcript hoặc dữ liệu phân tích vào initial payload.

Tận dụng cache phù hợp nhưng ledger và purchase result vẫn phải nhất quán.

---

# 24. Quy trình phát triển

Không triển khai toàn bộ vision trong một lần bằng code sinh tự động thiếu kiểm soát.

Phải phát triển theo vertical slices, mỗi giai đoạn có một trải nghiệm chạy được end-to-end.

## Phase 0 — Discovery & Product Design

Deliverables:

- Repository audit.
- Danh sách module tái sử dụng.
- Bản đồ route và data flow.
- Feature gap analysis.
- Product architecture.
- UX flows.
- Art direction.
- Wireframe hoặc prototype.
- Asset plan.
- Data model.
- Event contracts.
- Migration plan.
- Security model.
- Roadmap.
- Test strategy.

Lưu tài liệu theo convention của repo, ưu tiên `prd/mp-office/` nếu phù hợp.

Giải thích rõ điểm nào kế thừa Gamification PRD và điểm nào thay đổi.

Không sửa PRD upstream không liên quan.

## Phase 1 — My Desk Vertical Slice

Đây là milestone ưu tiên cao nhất.

Phạm vi:

- Office route.
- Feature flag mặc định tắt.
- Classic Mode fallback.
- Một cảnh 3D có chất lượng hình ảnh tốt.
- Một desk template hoàn chỉnh.
- Khoảng 12–20 vật phẩm đồng nhất về phong cách.
- Camera và hotspot.
- Navigation tới khóa học, Practice, Skill Journey.
- Game profile và HUD.
- Reward Engine cơ bản.
- EXP và Coin từ ít nhất một luồng LMS hoặc Practice thật.
- Level-up.
- Shop.
- Purchase transaction.
- Inventory.
- Placement editor cơ bản.
- Persist layout.
- Seed data an toàn.

Tiêu chí end-to-end:

Hoàn thành hoạt động học tập hợp lệ → backend ghi nhận event → worker cấp EXP và Coin → HUD cập nhật → mua vật phẩm → đặt vật phẩm lên bàn → refresh trang → dữ liệu vẫn được giữ nguyên.

Phải triển khai thật vòng lặp này.

Không chỉ xây scene 3D rồi hardcode EXP, Coin và nút mua.

## Phase 2 — Complete Core Gamification

- Hoàn thiện reward sources.
- Office Rank.
- Level rewards.
- Achievement.
- Daily cap.
- Reward configuration.
- Shop filters.
- Collection.
- Nhiều desk template.
- Layout presets.
- Avatar customization cơ bản.
- Admin economy controls.
- Audit và reconciliation.

## Phase 3 — AI-Powered LXP

- Daily Missions.
- Personalization Engine.
- Daily Call.
- Feedback-to-learning.
- Microlearning.
- Spaced repetition.
- MP Buddy.
- Skill Tree.
- Skill Passport.
- Skill Items.
- Boss Challenge cá nhân.

Tận dụng tối đa logic hiện có.

## Phase 4 — Social & Team Experience

- Desk visibility.
- Ghé thăm bất đồng bộ.
- Kudos.
- Team Office.
- Team Challenge.
- Weekly League.
- Hall of Fame.
- Moderation.
- Privacy controls.
- Gifts có kiểm soát.

Không triển khai leaderboard trước privacy và anti-abuse.

## Phase 5 — Living Office

- Pet.
- Seasonal content.
- Shop rotation.
- Nhiều theme.
- Avatar animation nâng cao.
- Realtime presence tùy chọn.
- Friendly Duel.
- MP Tower.
- Team decoration.

## Phase 6 — Advanced Simulation & Business Impact

- Virtual Shift.
- Tình huống nhiều bước.
- Tích hợp QA nếu có nguồn hợp lệ.
- Performance-to-learning.
- Skill gap analytics.
- Learning effectiveness evaluation.

Chỉ tích hợp CRM, QA hoặc contact center thật khi đã xác minh API, phân quyền, bảo mật và quy trình nghiệp vụ.

Không tự giả định tồn tại các tích hợp này.

---

# 25. Testing và Acceptance Criteria

## 25.1. Unit Tests

Bắt buộc có test cho:

- Level curve.
- Level boundary.
- Max level.
- Multi-level rewards.
- EXP rules.
- Coin rules.
- Daily cap.
- Feature flag.
- Reward eligibility.
- Idempotency.
- Quest completion.
- Skill item eligibility.
- Item unlock condition.
- Placement validation.
- Collision detection.
- Week boundary và timezone.
- League tie-breaker khi triển khai.

## 25.2. Integration Tests

Kiểm tra:

- Hoàn thành bài học sinh đúng reward.
- Event retry không sinh reward trùng.
- AI Practice chưa chấm không cấp bonus đạt.
- Review và regrade không thưởng lặp.
- Hai request mua đồng thời không làm số dư âm.
- Purchase failure rollback đúng.
- Không mua được vật phẩm locked.
- Không đặt được vật phẩm chưa sở hữu.
- Layout update không vượt quyền.
- Skill item được cấp đúng một lần.
- Feature tắt không làm hỏng LMS.
- Worker restart có thể tiếp tục xử lý event hợp lệ.
- Rule version và effective time hoạt động đúng.

## 25.3. E2E Tests

Luồng chính:

1. Đăng nhập learner.
2. Mở Office.
3. Xem bàn.
4. Click hotspot.
5. Hoàn thành nhiệm vụ học tập.
6. Nhận reward.
7. Mua item.
8. Trang trí bàn.
9. Lưu layout.
10. Refresh và kiểm tra persistence.
11. Chuyển sang Classic Mode.
12. Kiểm tra EXP, Coin và inventory đồng nhất.
13. Tắt feature và kiểm tra LMS hoạt động bình thường.

## 25.4. Visual QA

- Không clipping bất thường.
- Không camera xuyên tường.
- Không model lơ lửng sai vị trí.
- Không tràn text tiếng Việt.
- Không HUD che các hotspot quan trọng.
- Không nút mất trạng thái.
- Không layout vỡ trên laptop nhỏ.
- Không lỗi khi WebGL không khả dụng.
- Không console error nghiêm trọng.
- Có loading, empty, error và locked states.
- Có screenshot đối chiếu mục tiêu thiết kế.

## 25.5. Regression

Không làm hỏng:

- Login.
- Employee access.
- Course enrollment.
- Lesson completion.
- Exercise submission.
- Certificates.
- Practice calls.
- Skill assessment.
- Existing permissions.
- Existing reports.
- Dashboard ngoài Office.

Chạy các lệnh typecheck, test, lint và build phù hợp với package đã sửa.

Không tuyên bố tất cả test pass nếu chưa thực thi.

---

# 26. Product Success Metrics

Không đánh giá thành công chỉ qua tổng EXP hay số lượng item đã mua.

Các giả thuyết pilot:

| Chỉ số | Mục tiêu tham khảo |
|---|---|
| Weekly Active Learners | Tăng 20% tương đối so với baseline. |
| Course completion rate | Tăng 15 điểm phần trăm. |
| Time to competency | Giảm khoảng 20%. |
| Practice completion | Tăng so với trải nghiệm hiện tại. |
| Skill improvement | Cải thiện trên bài đánh giá độc lập. |
| Knowledge retention | Cải thiện sau 7 và 30 ngày. |
| Training satisfaction | Tăng mức hài lòng của người học. |
| QA performance | Có tín hiệu cải thiện nếu có dữ liệu hợp lệ. |

Các con số là mục tiêu thử nghiệm, không phải cam kết hiệu quả.

Thiết kế telemetry đủ để đo trước và sau pilot.

Ưu tiên đánh giá cùng nhóm đối chứng hoặc baseline tương đương về vai trò, cơ hội học và thời gian.

Theo dõi tác động không mong muốn:

- Người dùng cày điểm thay vì học.
- Áp lực từ leaderboard.
- Tăng thời gian sử dụng nhưng không tăng năng lực.
- Chi phí AI bất thường.
- Giảm hiệu năng máy tính.
- Lạm dụng social features.

---

# 27. Những nguyên tắc không được vi phạm

1. Không viết lại LMS, Practice hoặc Skill Management khi module hiện tại đáp ứng được.
2. Không dùng mock data làm nghiệp vụ production.
3. Không thưởng login, page view, like hoặc thời gian mở ứng dụng.
4. Không đánh đồng EXP với năng lực thật.
5. Không dùng Office Rank như cấp bậc nhân sự.
6. Không nạp Coin bằng tiền thật.
7. Không chuyển Coin trực tiếp.
8. Không gambling, loot box hoặc đặt cược.
9. Không phạt nghỉ học, nghỉ phép hoặc thua game.
10. Không thu hồi vật phẩm hợp lệ vì không hoạt động.
11. Không leaderboard cá nhân toàn công ty.
12. Không bêu tên người học yếu.
13. Không công khai dữ liệu Practice trái phép.
14. Không sử dụng game để giám sát thời gian làm việc.
15. Không cấp vật phẩm năng lực thiếu bằng chứng.
16. Không tính reward ở client.
17. Không cho phép số dư âm.
18. Không bỏ qua idempotency, authorization và transaction.
19. Không làm chậm các route LMS không liên quan.
20. Không ép người dùng sử dụng 3D.
21. Không sử dụng asset vi phạm giấy phép.
22. Không triển khai giao diện thô sơ chỉ để đánh dấu hoàn thành.
23. Không thay đổi schema hoặc dữ liệu production thiếu migration và quy trình phù hợp.
24. Không tự ý thay đổi cơ chế grading, certificate hoặc compliance.
25. Không thêm framework hoặc dependency thiếu căn cứ.
26. Không xây tính năng mang tính trình diễn nhưng không có backend thật rồi gọi đó là hoàn thành.
27. Không mở rộng phạm vi ngoài MP Office nếu không cần thiết.
28. Không commit secret, dữ liệu khách hàng thật hoặc thông tin nhân viên nhạy cảm.
29. Không tự deploy production hoặc push thay đổi khi chưa được cấp quyền thực hiện.

---

# 28. Yêu cầu thực thi dành cho Coding Agent

Hãy bắt đầu bằng việc nghiên cứu repository, sau đó trực tiếp thực hiện công việc.

Không chỉ trả lời bằng một danh sách ý tưởng.

## Bước 1 — Understand

Đọc code, tài liệu, schema, prototype và các dependency liên quan.

Kiểm tra trạng thái git và bảo toàn thay đổi chưa commit của người dùng.

Xác định chính xác module có thể tái sử dụng, integration points, rủi ro, API và permission model.

## Bước 2 — Design

Tạo PRD và thiết kế kỹ thuật cho MP Office.

Xây dựng UI concept, design system extension, asset strategy và experience flow.

So sánh các phương án 3D và chọn phương án phù hợp với codebase.

Ghi rõ những giả định và quyết định thiết kế chưa được người dùng phê duyệt.

## Bước 3 — Plan

Chia công việc theo dependency và vertical slice.

Phân loại:

- P0: cần để vòng lặp đầu tiên hoạt động.
- P1: core gamification và LXP.
- P2: social và seasonal.
- P3: advanced simulation và mở rộng thế giới.

Không triển khai P2 hoặc P3 khi P0 còn lỗi nghiêm trọng.

## Bước 4 — Implement

Ưu tiên Phase 1 — My Desk Vertical Slice.

Viết code theo architecture hiện có.

Mỗi thay đổi database phải có migration.

Mỗi business rule quan trọng phải có test.

Mọi trang mới phải có loading, error, empty state, permission handling và i18n phù hợp.

Không để TODO tại các luồng giao dịch, kiểm tra số dư, cấp thưởng hoặc phân quyền quan trọng rồi coi là hoàn thành.

## Bước 5 — Verify

Chạy ứng dụng và kiểm thử toàn bộ luồng.

Sử dụng Playwright để tự kiểm tra UI nếu môi trường hỗ trợ.

Chụp screenshot thực tế.

Đối chiếu giao diện với Art Direction.

Sửa lỗi chức năng, hiệu năng và thẩm mỹ trước khi chuyển phase.

Nếu không thể chạy một phần vì môi trường thiếu dependency, thiếu dịch vụ AI, thiếu database hoặc thiếu asset, hãy ghi rõ blocker. Không giả lập kết quả kiểm thử.

## Bước 6 — Report

Sau mỗi milestone, báo cáo:

- Tính năng đã hoàn thành.
- File đã tạo hoặc sửa.
- Thay đổi kiến trúc.
- Migration.
- Test đã chạy và kết quả thật.
- Screenshot.
- Hạn chế hiện tại.
- Rủi ro.
- Technical debt.
- Các phần chưa hoàn thành.
- Việc cần làm tiếp theo.

Cập nhật tài liệu và task tracker trong repository để phiên làm việc tiếp theo có thể tiếp tục mà không phải nghiên cứu lại từ đầu.

Nếu phạm vi vượt quá khả năng của một phiên làm việc, ưu tiên hoàn thiện một vertical slice có thể sử dụng được và dừng ở checkpoint an toàn, thay vì tạo hàng loạt module dang dở.

Chỉ yêu cầu quyết định từ người dùng khi có vấn đề thực sự cần xác nhận, chẳng hạn thay đổi phá vỡ compatibility, chi phí dịch vụ mới, sử dụng asset trả phí hoặc thao tác ảnh hưởng production.

Đối với quyết định kỹ thuật thông thường, hãy chủ động lựa chọn phương án tốt nhất, ghi lại lý do và tiếp tục.

---

# 29. Definition of Done

MP Office MVP chỉ được xem là thành công khi:

Một nhân viên đăng nhập vào một bàn làm việc 3D đẹp, có thể tương tác với đồ vật, bắt đầu một bài học hoặc cuộc gọi Practice thật, nhận kết quả học tập, được cấp EXP và Coin đúng quy tắc, mua vật phẩm, trang trí không gian riêng, lưu lại bố cục, quay lại vào ngày hôm sau và tiếp tục hành trình phát triển.

Toàn bộ vòng lặp phải sử dụng dữ liệu thật, phân quyền thật, giao dịch thật và không ảnh hưởng đến LMS hiện tại.

Nhân viên cảm thấy đây là không gian của mình.

Người quản lý có thể thấy được giá trị đào tạo.

Đội kỹ thuật có thể tiếp tục phát triển sản phẩm một cách an toàn, có kiểm thử và dễ bảo trì.

**Hãy xây dựng MP Office như một sản phẩm LXP có bản sắc riêng, không phải một dashboard LMS được trang trí bằng vài yếu tố game.**