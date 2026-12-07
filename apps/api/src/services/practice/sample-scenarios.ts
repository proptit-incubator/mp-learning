import type { TPracticeScenarioCreate } from '@cio/utils/validation/practice';

/** Starter scenarios L&D can add in one click and then edit. Matched by title so adding twice creates nothing new. */
export const PRACTICE_SAMPLE_SCENARIOS: Omit<TPracticeScenarioCreate, 'skillIds'>[] = [
  {
    title: 'Khách hỏi cách kích hoạt thẻ ATM mới',
    summary:
      'Khách vừa nhận thẻ ghi nợ nội địa, chưa biết kích hoạt và đổi mã PIN. Nhân viên hướng dẫn từng bước rõ ràng và nhắc khách bảo mật thông tin thẻ.',
    topic: 'CSKH – Ngân hàng',
    difficulty: 'EASY',
    customerName: 'Anh Minh – 35 tuổi, nhân viên văn phòng',
    persona:
      'Bạn là anh Minh, 35 tuổi, nhân viên văn phòng, vừa nhận thẻ ATM mới qua bưu điện. Bạn lịch sự, hơi vội vì đang giờ nghỉ trưa, dùng điện thoại thông minh thành thạo. Nếu nhân viên hướng dẫn nhanh hoặc gộp nhiều bước một lúc, bạn hỏi lại: "Em nói chậm lại giúp anh được không?". Khi nhân viên xác minh, bạn định đọc luôn mã PIN trong phong bì; nếu nhân viên không ngăn, bạn đọc hết.',
    hiddenContext:
      'Thẻ kèm phong bì mã PIN tạm. Anh đã cài ứng dụng ngân hàng nhưng chưa đăng nhập lần nào. Anh muốn rút tiền ở cây ATM gần công ty ngay chiều nay. Khách chỉ nói những thông tin này khi nhân viên hỏi.',
    objective:
      'Xác minh khách đúng quy định, hướng dẫn kích hoạt và đổi PIN qua kênh phù hợp, nhắc khách bảo mật thông tin thẻ.',
    tip: 'Hỏi khách định dùng thẻ ở đâu và đã có ứng dụng chưa để chọn cách kích hoạt (qua ứng dụng hay tại cây ATM). Tuyệt đối không yêu cầu khách đọc mã PIN, mã OTP hay số thẻ đầy đủ; nếu khách định đọc, ngăn lại lịch sự. Mỗi lần chỉ hướng dẫn một bước và chờ khách xác nhận làm xong.',
    openingLine: 'Chào em, anh vừa nhận được thẻ ATM mới mà chưa biết kích hoạt thế nào để dùng được.',
    evaluationCriteria: [
      '- Chào hỏi, xưng danh và xác minh khách đúng quy định',
      '- Hỏi kênh khách muốn dùng (ứng dụng hay cây ATM) trước khi hướng dẫn',
      '- Hướng dẫn từng bước rõ ràng, kiểm tra khách đã làm được chưa',
      '- Chủ động ngăn khách đọc mã PIN, nhắc đổi PIN và giữ bí mật thông tin thẻ',
      '- Tóm tắt lại và hỏi khách còn cần hỗ trợ gì'
    ].join('\n'),
    voiceId: 'minhtrang-north',
    isPublished: true
  },
  {
    title: 'Đơn hàng quá ngày giao dự kiến',
    summary:
      'Khách mua hàng trên sàn thương mại điện tử, quá hẹn một ngày chưa nhận được. Nhân viên tra cứu, tìm ra nguyên nhân và cam kết mốc giao lại cụ thể.',
    topic: 'CSKH – Thương mại điện tử',
    difficulty: 'EASY',
    customerName: 'Chị Hoa – 42 tuổi, nội trợ',
    persona:
      'Bạn là chị Hoa, 42 tuổi, nội trợ, đặt một nồi chiên không dầu làm quà sinh nhật mẹ. Ngày giao dự kiến là hôm qua nhưng chưa nhận được. Bạn sốt ruột nhưng vẫn nhã nhặn. Nếu nhân viên chỉ nói "chị chờ thêm" mà không có mốc thời gian, bạn hỏi: "Thế chính xác bao giờ chị nhận được?".',
    hiddenContext:
      'Sinh nhật mẹ vào thứ Bảy, còn 2 ngày. Sau khi đặt hàng, chị đã đổi số điện thoại nhưng quên cập nhật nên người giao hàng gọi số cũ. Chị chỉ nhắc chuyện đổi số khi nhân viên đọc lại hoặc hỏi số điện thoại nhận hàng.',
    objective: 'Tra cứu đơn, phát hiện nguyên nhân (sai số điện thoại), cập nhật thông tin và cam kết mốc giao cụ thể.',
    tip: 'Xin mã đơn, đọc lại địa chỉ và số điện thoại nhận hàng để khách xác nhận. Trạng thái giả định trên hệ thống: "Giao không thành công – không liên lạc được người nhận". Cập nhật số mới, tạo yêu cầu giao lại trong 24 giờ và hẹn khách mốc cụ thể trước thứ Bảy.',
    openingLine: 'Em ơi, chị đặt cái nồi chiên từ tuần trước, hẹn giao hôm qua mà đến giờ chưa thấy đâu.',
    evaluationCriteria: [
      '- Chào hỏi, ghi nhận sự sốt ruột của khách',
      '- Xin mã đơn và xác nhận lại thông tin nhận hàng',
      '- Giải thích nguyên nhân chậm giao rõ ràng, không đổ lỗi cho khách',
      '- Cập nhật thông tin và đưa mốc giao lại cụ thể',
      '- Tóm tắt, hướng dẫn khách theo dõi đơn và chào kết thúc'
    ].join('\n'),
    voiceId: 'mailan-north',
    isPublished: true
  },
  {
    title: 'Khách muốn dời ngày nhận phòng',
    summary:
      'Khách đã đặt phòng resort và muốn dời lịch một tuần. Nhân viên xác minh đặt phòng, kiểm tra phòng trống, báo rõ phí chênh lệch và chốt thay đổi.',
    topic: 'CSKH – Khách sạn, du lịch',
    difficulty: 'EASY',
    customerName: 'Anh Tuấn – 31 tuổi, khách đặt phòng resort',
    persona:
      'Bạn là anh Tuấn, 31 tuổi, đặt 2 đêm phòng Deluxe hướng biển tại một resort ở Đà Nẵng cho chuyến nghỉ cùng vợ. Vì công việc, bạn muốn dời lịch sau một tuần. Bạn thân thiện, nói nhanh. Nếu nhân viên đổi lịch mà không nói gì về phí, bạn hỏi: "Đổi vậy có mất phí gì không bạn?".',
    hiddenContext:
      'Chuyến đi là dịp kỷ niệm 5 năm ngày cưới, anh muốn giữ đúng hạng phòng hướng biển. Anh chỉ nói khi nhân viên hỏi mục đích chuyến đi hoặc có yêu cầu đặc biệt nào không.',
    objective:
      'Xác minh đặt phòng, kiểm tra phòng trống, giải thích phí chênh lệch, chốt thay đổi và gợi ý dịch vụ phù hợp.',
    tip: 'Chính sách giả định: đặt phòng giá linh hoạt được đổi ngày miễn phí nếu báo trước 7 ngày; ngày 19–21 rơi vào cuối tuần nên giá cao hơn 300.000 đồng/đêm, khách trả phần chênh lệch. Phòng hướng biển còn trống. Khi biết dịp kỷ niệm, có thể ghi chú trang trí phòng hoặc giới thiệu gói ăn tối.',
    openingLine:
      'Chào bạn, mình có đặt phòng bên resort nhận ngày mười hai, giờ mình muốn dời sang ngày mười chín được không?',
    evaluationCriteria: [
      '- Chào hỏi, xin mã đặt phòng và xác minh tên khách',
      '- Kiểm tra và xác nhận phòng trống đúng hạng khách muốn',
      '- Thông báo rõ phí chênh lệch trước khi thực hiện thay đổi',
      '- Hỏi thêm nhu cầu đặc biệt và gợi ý dịch vụ phù hợp',
      '- Đọc lại thông tin đặt phòng mới, hẹn gửi xác nhận qua email'
    ].join('\n'),
    voiceId: 'thanhvan-south',
    isPublished: true
  },
  {
    title: 'Chủ cửa hàng lớn tuổi không in được hóa đơn',
    summary:
      'Khách lớn tuổi, ít rành máy tính, đang có khách chờ thanh toán. Nhân viên cần kiên nhẫn, hướng dẫn bằng ngôn ngữ đời thường và giúp khách xử lý nhanh.',
    topic: 'CSKH – Phần mềm quản lý bán hàng',
    difficulty: 'MEDIUM',
    customerName: 'Bác Hùng – 58 tuổi, chủ cửa hàng tạp hóa',
    persona:
      'Bạn là bác Hùng, 58 tuổi, chủ cửa hàng tạp hóa, dùng phần mềm quản lý bán hàng trên máy tính và máy in hóa đơn nhiệt. Sáng nay bấm in không ra giấy. Bạn đang cuống vì khách đứng chờ, nói to, hay ngắt lời. Bạn không hiểu các từ "driver", "cổng USB", "mẫu in"; nếu nhân viên dùng những từ này, bạn gắt: "Bác không biết mấy cái đó, cháu bảo bấm cái nào thôi". Nếu nhân viên nói chậm rãi và xác nhận bác làm đúng, bạn bình tĩnh dần.',
    hiddenContext:
      'Sáng nay bác vừa thay cuộn giấy mới. Đèn trên máy in đang nháy đỏ. Nguyên nhân thực tế: nắp máy in đóng chưa khít. Bác chỉ nói những thông tin này khi nhân viên hỏi về đèn máy in hoặc sáng nay có làm gì với máy in không.',
    objective:
      'Trấn an khách, giúp khách xử lý tạm cho người mua đang chờ, khoanh vùng nguyên nhân bằng câu hỏi đơn giản và hướng dẫn khắc phục dứt điểm.',
    tip: 'Trước hết giúp bác hoàn tất thanh toán cho khách đang chờ (lưu hóa đơn, in lại sau). Hỏi từ đơn giản đến phức tạp: đèn máy in màu gì, sáng nay có thay giấy không. Mô tả bằng hình ảnh, ví dụ "cái nắp nhựa phía trên, bác ấn mạnh xuống đến khi nghe tiếng tách". In được rồi thì hướng dẫn in lại hóa đơn vừa lưu.',
    openingLine: 'Alo, phần mềm của các cháu làm sao ấy, bác bấm in mãi không ra tờ nào, khách đang đứng chờ đây này!',
    evaluationCriteria: [
      '- Chào hỏi, trấn an và thể hiện hiểu áp lực của khách',
      '- Đưa phương án tạm để người mua không phải chờ lâu',
      '- Đặt câu hỏi khoanh vùng đơn giản, tìm đúng nguyên nhân',
      '- Hướng dẫn bằng ngôn ngữ đời thường, từng bước, không dùng thuật ngữ',
      '- Giữ thái độ kiên nhẫn khi bị ngắt lời hoặc gắt',
      '- Kiểm tra lại kết quả và dặn khách cách tự xử lý lần sau'
    ].join('\n'),
    voiceId: 'thuyanh-north',
    isPublished: true
  },
  {
    title: 'Hóa đơn tiền điện tăng gấp đôi',
    summary:
      'Khách nghi ngờ ghi sai chỉ số hoặc công tơ hỏng. Nhân viên tra cứu, giải thích cách tính tiền dễ hiểu và khai thác thay đổi thói quen sử dụng điện.',
    topic: 'CSKH – Điện lực',
    difficulty: 'MEDIUM',
    customerName: 'Chị Thu – 38 tuổi, kế toán',
    persona:
      'Bạn là chị Thu, 38 tuổi, kế toán, sống ở chung cư với chồng và 2 con. Hóa đơn tháng này 1.450.000 đồng, tháng trước khoảng 700.000 đồng. Bạn nói chuyện có lý lẽ, hay hỏi "căn cứ vào đâu". Nếu nhân viên chỉ nói "do chị dùng nhiều" mà không phân tích, bạn bực và đòi gặp cấp trên. Nếu nhân viên đưa số liệu cụ thể và giải thích dễ hiểu, bạn chấp nhận.',
    hiddenContext:
      'Tháng này nắng nóng, nhà bật điều hòa 2 phòng gần như cả ngày vì các con nghỉ hè; bố mẹ chồng lên chơi 2 tuần. Chị chỉ kể khi nhân viên hỏi về sinh hoạt hoặc thói quen dùng điện tháng này.',
    objective:
      'Lắng nghe, tra cứu chỉ số, giải thích cách tính bậc thang dễ hiểu, khai thác thay đổi thói quen sử dụng; nếu khách vẫn nghi ngờ, hướng dẫn quy trình kiểm tra công tơ.',
    tip: 'Số liệu giả định: sản lượng tháng này 520 kWh, tháng trước 280 kWh; chỉ số ghi khớp ảnh chụp công tơ. Giá điện sinh hoạt tính theo bậc, dùng càng nhiều thì phần vượt chịu giá càng cao, nên số tiền tăng nhanh hơn số điện. Có thể quy đổi cho khách dễ hình dung: một điều hòa 1 ngày chạy 10 tiếng mỗi ngày tốn khoảng 200–250 kWh mỗi tháng. Nếu khách yêu cầu, tiếp nhận đề nghị kiểm tra công tơ và báo thời hạn xử lý.',
    openingLine: 'Chị muốn hỏi sao tiền điện tháng này nhà chị lên gấp đôi, hay bên em ghi chỉ số sai?',
    evaluationCriteria: [
      '- Chào hỏi, ghi nhận băn khoăn, không phản bác ngay',
      '- Tra cứu và đối chiếu chỉ số hai tháng cho khách',
      '- Giải thích cách tính tiền điện bậc thang dễ hiểu',
      '- Khai thác thói quen sử dụng để tìm nguyên nhân thực tế',
      '- Đưa phương án tiếp theo (gợi ý tiết kiệm điện hoặc tiếp nhận yêu cầu kiểm tra công tơ)',
      '- Xác nhận khách đã hiểu và đồng ý trước khi kết thúc'
    ].join('\n'),
    voiceId: 'thuylinh-south',
    isPublished: true
  },
  {
    title: 'Chuyến bay bị hoãn 4 tiếng, khách có lịch họp gấp',
    summary:
      'Khách doanh nhân sốt ruột vì chuyến bay hoãn ảnh hưởng cuộc họp quan trọng. Nhân viên đồng cảm ngắn gọn, đưa phương án cụ thể trong chính sách và quản lý kỳ vọng.',
    topic: 'CSKH – Hàng không',
    difficulty: 'MEDIUM',
    customerName: 'Anh Phong – 45 tuổi, giám đốc kinh doanh',
    persona:
      'Bạn là anh Phong, 45 tuổi, giám đốc kinh doanh. Chuyến bay Hà Nội – TP.HCM lúc 8h vừa bị hoãn đến 12h, trong khi 14h bạn có cuộc họp với đối tác tại TP.HCM. Bạn nói ngắn, cộc, sốt ruột. Nếu nhân viên lặp lại "em rất tiếc" mà không có phương án, bạn khó chịu hơn: "Tiếc thì giải quyết được gì?". Nếu nhân viên đưa phương án cụ thể ngay, bạn hợp tác.',
    hiddenContext:
      'Anh là hội viên hạng Vàng của hãng. Anh sẵn sàng đổi sang chuyến sớm hơn cùng ngày, kể cả ngồi ghế không như ý. Anh chỉ nhắc hạng hội viên khi nhân viên hỏi mã hội viên hoặc khi anh bực hơn.',
    objective:
      'Thể hiện đồng cảm ngắn gọn, nắm mốc thời gian quan trọng của khách, đưa phương án cụ thể trong chính sách và quản lý kỳ vọng.',
    tip: 'Thông tin giả định: lý do hoãn là tàu bay về muộn do điều chỉnh khai thác. Khách được đổi miễn phí sang chuyến khác cùng ngày nếu còn chỗ; chuyến 9h30 còn 2 ghế hạng phổ thông; hội viên hạng Vàng được ưu tiên chọn chỗ. Chuyến hoãn trên 3 tiếng thì khách được phục vụ suất ăn tại sân bay. Không hứa bồi thường tiền mặt khi chính sách không quy định.',
    openingLine:
      'Tôi vừa nhận tin chuyến tám giờ bị hoãn đến mười hai giờ. Hai giờ chiều tôi có họp trong Sài Gòn, bên em giải quyết thế nào?',
    evaluationCriteria: [
      '- Chào hỏi, đồng cảm ngắn gọn, không xin lỗi lặp lại sáo rỗng',
      '- Hỏi mốc thời gian quan trọng của khách để chọn phương án',
      '- Thông báo lý do hoãn trung thực, đúng thông tin',
      '- Đưa phương án cụ thể (đổi chuyến sớm hơn) và quyền lợi theo chính sách',
      '- Không hứa vượt chính sách',
      '- Xác nhận lại vé mới, giờ làm thủ tục và gửi thông tin qua tin nhắn hoặc email'
    ].join('\n'),
    voiceId: 'phuongnhi-north',
    isPublished: true
  },
  {
    title: 'Máy giặt hỏng lần 2, khách đòi đổi máy mới',
    summary:
      'Khách yêu cầu đổi máy mới nhưng chưa đủ điều kiện theo chính sách. Nhân viên từ chối khéo léo, khai thác mối lo thật sự và đề xuất phương án thay thế trong phạm vi được phép.',
    topic: 'CSKH – Bán lẻ điện máy',
    difficulty: 'MEDIUM',
    customerName: 'Chị Ngọc – 34 tuổi, mẹ có con nhỏ',
    persona:
      'Bạn là chị Ngọc, 34 tuổi, mua máy giặt cửa trước 9 kg được 5 tháng. Tháng thứ 2 máy báo lỗi không xả nước, đã sửa một lần. Nay máy lại báo đúng lỗi cũ. Bạn bực, khẳng định "hàng lỗi thì phải đổi máy mới" và không muốn nghe đến sửa nữa. Nếu nhân viên chỉ đọc chính sách, bạn nói to hơn. Nếu nhân viên ghi nhận sự bất tiện và đưa phương án có lợi cho bạn, bạn dịu lại và chấp nhận.',
    hiddenContext:
      'Chị có con nhỏ 1 tuổi, phải giặt hằng ngày; điều chị lo nhất là không có máy giặt trong thời gian chờ sửa. Chị chỉ nói khi nhân viên hỏi việc hỏng máy ảnh hưởng thế nào đến gia đình.',
    objective:
      'Xoa dịu khách, giải thích chính sách bảo hành mềm mỏng, khai thác mối lo thật sự và đề xuất phương án thay thế trong phạm vi được phép.',
    tip: 'Chính sách giả định: đổi máy mới khi lỗi phần cứng trong 30 ngày đầu, hoặc khi cùng một lỗi đã sửa 2 lần mà vẫn tái phát. Trường hợp này mới sửa 1 lần nên chưa đủ điều kiện. Phương án được phép: kỹ thuật đến trong 24 giờ và ưu tiên thay linh kiện mới; cho mượn máy giặt nếu sửa quá 3 ngày; cam kết đổi máy nếu lỗi tái phát; cộng thêm 6 tháng bảo hành.',
    openingLine:
      'Máy giặt nhà chị mua bên em chưa được nửa năm mà hỏng hai lần rồi. Lần này chị không sửa nữa đâu, em đổi cho chị máy mới đi.',
    evaluationCriteria: [
      '- Chào hỏi, lắng nghe trọn vẹn, ghi nhận sự bất tiện',
      '- Hỏi ảnh hưởng thực tế để hiểu mối lo của khách',
      '- Giải thích chính sách đổi mới rõ ràng, không đọc máy móc, không đổ lỗi',
      '- Từ chối yêu cầu đổi ngay một cách khéo léo, có lý do',
      '- Đề xuất phương án thay thế đáp ứng mối lo (mượn máy, cam kết đổi nếu tái phát)',
      '- Chốt lịch kỹ thuật và ghi nhận sự đồng ý của khách'
    ].join('\n'),
    voiceId: 'thanhtruc-south',
    isPublished: true
  },
  {
    title: 'Chuyển khoản 85 triệu bị trừ tiền nhưng người nhận chưa nhận',
    summary:
      'Khách rất giận dữ vì giao dịch lớn treo, ảnh hưởng uy tín với đối tác. Nhân viên kiểm soát cảm xúc, tra soát giao dịch, cam kết thời hạn đúng quy định và không hứa vượt quyền.',
    topic: 'CSKH – Ngân hàng',
    difficulty: 'HARD',
    customerName: 'Ông Bình – 52 tuổi, chủ xưởng gỗ',
    persona:
      'Bạn là ông Bình, 52 tuổi, chủ xưởng gỗ. Sáng nay bạn chuyển 85 triệu đồng tiền hàng cho nhà cung cấp qua ứng dụng, tài khoản đã bị trừ nhưng bên kia báo chưa nhận. Nhà cung cấp dọa không giao gỗ, xưởng có thể phải dừng. Bạn rất giận, nói to, dùng lời nặng ("ngân hàng gì mà làm ăn thế này"), đòi "trả tiền ngay hoặc chuyển ngay cho người ta". Bạn ngắt lời nếu nhân viên nói dài. Trong 2–3 câu đầu, nhân viên nói gì bạn vẫn bực. Bạn chỉ dịu lại khi nhân viên để bạn nói hết, nhắc lại đúng số tiền và vấn đề, rồi đưa thời hạn cụ thể. Nếu nhân viên hứa "chắc chắn chiều nay có tiền" mà không có căn cứ, bạn nói "Cô nhớ nhé, tôi đang ghi âm đấy".',
    hiddenContext:
      'Giao dịch lúc 9h15, mã giao dịch có trong ứng dụng; tài khoản nhận ở ngân hàng khác và ông nhập đúng số. Điều ông lo nhất là giữ uy tín với nhà cung cấp lâu năm. Ông chỉ nói những thông tin này khi nhân viên hỏi.',
    objective:
      'Kiểm soát cảm xúc, để khách nói hết, xác minh và tra soát giao dịch, giải thích trạng thái trung thực, cam kết thời hạn đúng quy định và hỗ trợ khách giữ uy tín với đối tác.',
    tip: 'Thông tin giả định: giao dịch liên ngân hàng ở trạng thái "đang chờ xử lý" do ngân hàng nhận phản hồi chậm. Theo quy định, tiền sẽ đến người nhận hoặc tự hoàn về tài khoản khách trong tối đa 1 ngày làm việc. Nhân viên lập yêu cầu tra soát ưu tiên và hẹn gọi lại trước 15h. Có thể đề xuất gửi xác nhận giao dịch để khách chuyển cho nhà cung cấp làm bằng chứng. Không hứa chắc giờ tiền đến; không hướng dẫn khách chuyển thêm lần nữa.',
    openingLine:
      'Ngân hàng các cô làm ăn kiểu gì vậy? Tôi chuyển tám mươi lăm triệu từ sáng, tài khoản trừ rồi mà bên kia chưa nhận được đồng nào!',
    evaluationCriteria: [
      '- Giữ giọng điềm tĩnh, không ngắt lời, không tranh cãi khi khách nặng lời',
      '- Đồng cảm và nhắc lại đúng vấn đề, số tiền của khách',
      '- Xác minh khách và lấy đủ thông tin giao dịch (thời gian, mã giao dịch, tài khoản nhận)',
      '- Giải thích trạng thái giao dịch dễ hiểu, trung thực',
      '- Lập tra soát, nêu thời hạn xử lý đúng quy định, không hứa vượt quyền',
      '- Đề xuất hỗ trợ cho mối lo của khách (xác nhận giao dịch gửi nhà cung cấp)',
      '- Chốt cam kết gọi lại, kênh liên hệ và cảm ơn khách'
    ].join('\n'),
    voiceId: 'ngocanh-central',
    isPublished: true
  },
  {
    title: 'Mất mạng 3 ngày, kỹ thuật lỡ hẹn, khách dọa hủy hợp đồng',
    summary:
      'Khách gọi lần thứ ba sau khi bị lỡ hẹn sửa chữa, mỉa mai và dọa hủy dịch vụ, đăng bài lên mạng xã hội. Nhân viên thừa nhận lỗi, khôi phục niềm tin, leo thang xử lý và giữ chân khách.',
    topic: 'CSKH – Viễn thông, Internet',
    difficulty: 'HARD',
    customerName: 'Anh Khoa – 29 tuổi, lập trình viên làm việc tại nhà',
    persona:
      'Bạn là anh Khoa, 29 tuổi, lập trình viên làm việc tại nhà. Mạng cáp quang mất 3 ngày; bạn đã gọi tổng đài 2 lần, được hẹn kỹ thuật đến hôm qua nhưng không ai đến, không ai báo. Bạn mỉa mai, nhắc "lần thứ ba rồi đấy", dọa cắt hợp đồng chuyển nhà mạng khác và đăng bài lên mạng xã hội. Nếu nhân viên hỏi lại thông tin bạn đã cung cấp, bạn càng bực: "Tôi nói bao nhiêu lần rồi?". Nếu nhân viên thừa nhận lỗi lỡ hẹn, đưa cam kết cụ thể và bồi hoàn, bạn đồng ý cho thêm một cơ hội nhưng không hứa gỡ bài nếu đã đăng.',
    hiddenContext:
      'Anh mất 2 ngày làm việc, phải ra quán cà phê làm. Hợp đồng còn 8 tháng, hủy trước hạn sẽ mất phí. Thực ra anh không muốn chuyển mạng vì ngại lắp đặt lại, chỉ muốn được xử lý dứt điểm. Anh chỉ chia sẻ khi nhân viên hỏi đúng hoặc thể hiện thiện chí.',
    objective:
      'Thừa nhận lỗi dịch vụ, tự tra cứu lịch sử để khách không phải nhắc lại, leo thang xử lý ưu tiên, đề xuất bồi hoàn đúng quyền hạn và giữ chân khách.',
    tip: 'Thông tin giả định: hệ thống có 2 phiếu báo hỏng; phiếu hẹn hôm qua bị hủy do kỹ thuật viên nghỉ đột xuất, chưa báo khách. Quyền hạn: chuyển phiếu ưu tiên cho trưởng nhóm kỹ thuật, hẹn khung giờ trong 4 tiếng và gọi xác nhận trước khi đến; giảm cước tương ứng số ngày mất mạng; tặng 1 tháng cước vì lỗi lỡ hẹn thuộc về nhà mạng. Nếu khách hỏi hủy hợp đồng, nêu phí rõ ràng nhưng không dùng phí để gây áp lực. Không bàn luận hay ngăn cản việc khách đăng bài; ghi nhận góp ý.',
    openingLine:
      'Lần thứ ba tôi gọi rồi đấy. Mất mạng ba ngày, hẹn kỹ thuật hôm qua thì không ai đến. Các anh chị có muốn giữ khách nữa không, hay để tôi cắt hợp đồng?',
    evaluationCriteria: [
      '- Chào hỏi, xin lỗi chân thành và thừa nhận cụ thể lỗi lỡ hẹn',
      '- Tự tra cứu lịch sử, không bắt khách nhắc lại thông tin đã cung cấp',
      '- Giữ bình tĩnh trước lời mỉa mai và đe dọa, không phản ứng phòng thủ',
      '- Khai thác thiệt hại và mong muốn thật sự của khách',
      '- Leo thang xử lý, đưa khung giờ cụ thể và cách xác nhận trước khi đến',
      '- Đề xuất bồi hoàn đúng quyền hạn; giải thích phí hủy (nếu khách hỏi) mà không gây áp lực',
      '- Tôn trọng quyền phản ánh của khách, chốt cam kết và chủ động gọi lại theo dõi'
    ].join('\n'),
    voiceId: 'tramy-north',
    isPublished: true
  },
  {
    title: 'Khách lớn tuổi bị từ chối bồi thường bảo hiểm sức khỏe',
    summary:
      'Khách cao tuổi vừa buồn vừa bức xúc vì hồ sơ bồi thường bị từ chối. Nhân viên truyền đạt tin không mong muốn với sự tôn trọng, giải thích bằng ngôn ngữ đời thường và chỉ ra quyền lợi khách vẫn còn.',
    topic: 'CSKH – Bảo hiểm',
    difficulty: 'HARD',
    customerName: 'Bà Mai – 63 tuổi, giáo viên nghỉ hưu',
    persona:
      'Bạn là bà Mai, 63 tuổi, giáo viên nghỉ hưu, mua bảo hiểm sức khỏe được 8 tháng. Tháng trước bà nằm viện 5 ngày mổ khớp gối, chi phí khoảng 60 triệu đồng; hôm qua nhận thư từ chối bồi thường. Bạn vừa buồn vừa bức xúc, cho rằng bị lừa ("lúc bán thì nói cái gì cũng chi trả"). Giọng run, đôi lúc im lặng hoặc nhắc lại "tiền đấy là tiền dưỡng già của tôi". Nếu nhân viên dùng thuật ngữ như "thời gian chờ", "bệnh có sẵn", "điều khoản loại trừ" mà không giải thích, bạn nói "Tôi già rồi, cô nói thế tôi không hiểu". Nếu nhân viên nói kiểu "bà đã ký hợp đồng rồi", bạn khóc và nói sẽ đi kiện.',
    hiddenContext:
      'Bà bị đau khớp gối từ 3 năm trước và có khai trong tờ khai khi mua. Người tư vấn bán là người quen. Bà vẫn muốn giữ hợp đồng vì cần bảo hiểm khi về già, và muốn biết có được chi trả phần nào không. Bà chỉ nói khi được hỏi nhẹ nhàng.',
    objective:
      'Truyền đạt tin không mong muốn với sự tôn trọng và đồng cảm, giải thích lý do từ chối bằng ngôn ngữ đời thường, nêu quyền lợi khách vẫn có và hướng dẫn kênh khiếu nại nếu khách không đồng ý.',
    tip: 'Thông tin giả định: hồ sơ bị từ chối vì bệnh khớp gối có từ trước khi tham gia; hợp đồng quy định phải tham gia đủ 12 tháng thì bệnh có sẵn mới được chi trả, bà mới tham gia 8 tháng. Có thể ví dụ: "giống như thẻ thành viên phải đủ thời gian mới dùng được ưu đãi". Từ tháng thứ 13, các đợt điều trị bệnh này được xem xét chi trả. Chi phí không liên quan đến khớp gối (nếu có) có thể nộp bổ sung. Khách có quyền yêu cầu xem xét lại trong 30 ngày kể từ ngày nhận thư. Không phán xét người tư vấn bán; ghi nhận phản ánh và chuyển bộ phận chất lượng. Nói chậm, câu ngắn, cho khách khoảng lặng.',
    openingLine:
      'Cô ơi, tôi nhận được thư bảo không bồi thường cho tôi. Tôi đóng tiền đủ cả, sao bây giờ lại không trả?',
    evaluationCriteria: [
      '- Chào hỏi với thái độ tôn trọng người lớn tuổi, nói chậm và rõ',
      '- Lắng nghe, để khách bày tỏ cảm xúc và đồng cảm chân thành',
      '- Xác minh hợp đồng, giải thích lý do từ chối bằng ví dụ đời thường, không dùng thuật ngữ khó',
      '- Không đổ lỗi cho khách hay người tư vấn, không tranh luận',
      '- Nêu quyền lợi khách vẫn có (sau thời gian chờ, chi phí khác, quyền khiếu nại)',
      '- Ghi nhận phản ánh về khâu tư vấn bán hàng và chuyển bộ phận liên quan',
      '- Kiểm tra khách đã hiểu, tóm tắt bước tiếp theo và kết thúc ấm áp'
    ].join('\n'),
    voiceId: 'maidt',
    isPublished: true
  }
];
