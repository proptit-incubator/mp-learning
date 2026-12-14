import type { TSkillIcon } from '@cio/utils/validation/skills';

export interface SampleSkill {
  name: string;
  categoryName: string;
  icon: TSkillIcon;
  description: string;
  levelDescriptors: [string, string, string, string];
}

/** Starter skills the sample scenarios are graded on. Matched by name, so existing skills are reused as they are. */
export const PRACTICE_SAMPLE_SKILLS: SampleSkill[] = [
  {
    name: 'Lắng nghe và làm rõ nhu cầu',
    categoryName: 'Giao tiếp',
    icon: 'ear',
    description: 'Để khách nói hết, hỏi lại đúng chỗ và xác nhận mình đã hiểu đúng vấn đề trước khi xử lý.',
    levelDescriptors: [
      'Ngắt lời khách hoặc trả lời ngay khi chưa rõ vấn đề; không hỏi lại điều còn mơ hồ.',
      'Để khách nói hết và hỏi được một hai câu, nhưng câu hỏi còn chung chung nên chưa ra nguyên nhân thật.',
      'Hỏi câu mở đúng trọng tâm, tìm ra nguyên nhân hoặc nhu cầu thật và nhắc lại để khách xác nhận trước khi xử lý.',
      'Nhận ra cả điều khách chưa nói ra, dẫn dắt để khách tự kể, và tóm tắt lại gọn đến mức khách không phải nhắc lại lần nào.'
    ]
  },
  {
    name: 'Xử lý khách bức xúc',
    categoryName: 'Giao tiếp',
    icon: 'flame',
    description: 'Giữ bình tĩnh, xoa dịu cảm xúc và đưa khách đang tức giận về hướng giải quyết.',
    levelDescriptors: [
      'Tranh luận lại, đổ lỗi hoặc im lặng khi khách lớn tiếng; hứa điều ngoài thẩm quyền để khách dịu đi.',
      'Có xin lỗi nhưng chung chung, đi ngay vào giải thích; khách vẫn bực sau vài lượt trao đổi.',
      'Xin lỗi cụ thể về điều khách gặp phải trước khi giải thích, giữ giọng bình tĩnh khi bị ngắt lời; khách dịu lại trước khi kết thúc.',
      'Xử lý được cả khách khiếu nại lần hai hoặc dọa rời bỏ: nhận lỗi thẳng thắn, không bao biện, và biến cuộc gọi thành cơ hội giữ chân.'
    ]
  },
  {
    name: 'Giải thích rõ ràng, dễ hiểu',
    categoryName: 'Giao tiếp',
    icon: 'message-circle',
    description: 'Nói bằng ngôn ngữ đời thường, có số liệu cụ thể, đúng với trình độ của người nghe.',
    levelDescriptors: [
      'Dùng thuật ngữ nội bộ hoặc nói vòng vo; khách phải hỏi lại nhiều lần.',
      'Giải thích đúng nhưng dài, thiếu số liệu cụ thể hoặc còn lẫn thuật ngữ khó.',
      'Giải thích ngắn gọn bằng lời đời thường, có số tiền, ngày tháng cụ thể, và kiểm tra lại xem khách đã hiểu chưa.',
      'Điều chỉnh cách nói theo từng người (người lớn tuổi, người vội), dùng ví dụ gần gũi, khách hiểu ngay lần đầu.'
    ]
  },
  {
    name: 'Đưa giải pháp và cam kết cụ thể',
    categoryName: 'Xử lý',
    icon: 'handshake',
    description: 'Đề xuất phương án đúng quy định, nói rõ ai làm gì, khi nào, và khách sẽ nhận được gì.',
    levelDescriptors: [
      'Không đưa được phương án, hoặc hứa hẹn chung chung như "em sẽ báo lại".',
      'Có phương án đúng nhưng thiếu mốc thời gian hoặc không nói rõ bước tiếp theo.',
      'Đưa phương án đúng quy định, nêu mốc thời gian và kênh phản hồi cụ thể, xác nhận khách đồng ý.',
      'Đưa nhiều lựa chọn phù hợp hoàn cảnh của khách, lường trước thắc mắc tiếp theo và chốt được phương án khách hài lòng.'
    ]
  },
  {
    name: 'Giữ chân khách muốn hủy',
    categoryName: 'Bán hàng',
    icon: 'heart-handshake',
    description: 'Tìm lý do thật sau yêu cầu hủy và đưa ra lý do đủ thuyết phục để khách ở lại.',
    levelDescriptors: [
      'Làm thủ tục hủy ngay hoặc nài nỉ khách ở lại mà không hỏi lý do.',
      'Hỏi được lý do nhưng đưa ưu đãi chung chung, không gắn với điều khách đang cần.',
      'Tìm ra lý do thật, xử lý gốc rễ trước rồi mới đưa phương án giữ chân phù hợp; khách đồng ý cân nhắc hoặc ở lại.',
      'Giữ được khách đã quyết tâm rời đi bằng phương án đúng nhu cầu, không gây áp lực, khách cảm ơn khi kết thúc.'
    ]
  },
  {
    name: 'Chào hỏi và kết thúc cuộc gọi chuyên nghiệp',
    categoryName: 'Giao tiếp',
    icon: 'headset',
    description:
      'Chào và xưng danh đúng chuẩn, xưng hô phù hợp với từng khách, tóm tắt lại kết quả và chào kết thúc chu đáo.',
    levelDescriptors: [
      'Bỏ qua lời chào hoặc xưng danh, xưng hô thiếu phù hợp; kết thúc đột ngột, không tóm tắt.',
      'Chào và xưng danh đúng nhưng rập khuôn; có kết thúc nhưng không tóm tắt lại hoặc không hỏi khách còn cần gì.',
      'Chào, xưng danh và xưng hô đúng với khách; cuối cuộc gọi tóm tắt bước tiếp theo, hỏi khách còn cần hỗ trợ gì và chào kết thúc.',
      'Mở đầu tạo thiện cảm ngay, điều chỉnh giọng và nhịp nói theo từng khách (người vội, người lớn tuổi); kết thúc ấm áp, khách nắm rõ mọi việc tiếp theo.'
    ]
  },
  {
    name: 'Tuân thủ chính sách và bảo mật thông tin',
    categoryName: 'Quy trình và tuân thủ',
    icon: 'shield-check',
    description:
      'Xác minh khách đúng quy định, giữ bí mật thông tin nhạy cảm, nói đúng chính sách và không hứa vượt quyền hạn.',
    levelDescriptors: [
      'Bỏ qua bước xác minh, hỏi hoặc để khách đọc mã PIN, OTP; hứa điều chính sách không cho phép.',
      'Có xác minh nhưng thiếu bước, hoặc nói đúng chính sách nhưng vẫn buông lời hứa thiếu căn cứ khi khách gây áp lực.',
      'Xác minh đủ, chủ động ngăn khách tiết lộ thông tin nhạy cảm, chỉ cam kết trong quyền hạn và nêu đúng thời hạn quy định.',
      'Giữ vững quy định ngay cả khi khách giận dữ hoặc dọa dẫm, giải thích lý do khiến khách thông cảm và vẫn tìm được hỗ trợ tối đa trong phạm vi được phép.'
    ]
  },
  {
    name: 'Từ chối khéo và báo tin không mong muốn',
    categoryName: 'Giao tiếp',
    icon: 'scale',
    description:
      'Nói "không" hoặc báo tin xấu một cách tôn trọng, có lý do rõ ràng, và luôn kèm điều khách vẫn có thể nhận được.',
    levelDescriptors: [
      'Từ chối cộc lốc, đọc chính sách máy móc hoặc đổ lỗi cho khách ("chị đã ký rồi").',
      'Có giải thích lý do nhưng chưa đồng cảm, chưa đưa phương án thay thế nên khách vẫn thấy bị bỏ rơi.',
      'Đồng cảm trước, giải thích lý do bằng lời đời thường, rồi nêu ngay quyền lợi hoặc phương án thay thế khách vẫn có.',
      'Biến lời từ chối thành phương án khách thấy có lợi, giữ được lòng tin; khách chấp nhận và cảm ơn dù không nhận được điều ban đầu yêu cầu.'
    ]
  }
];

/** The skills each sample scenario is graded on, by scenario title and skill name. */
export const PRACTICE_SAMPLE_SCENARIO_SKILLS: Record<string, string[]> = {
  'Khách hỏi cách kích hoạt thẻ ATM mới': [
    'Chào hỏi và kết thúc cuộc gọi chuyên nghiệp',
    'Giải thích rõ ràng, dễ hiểu',
    'Tuân thủ chính sách và bảo mật thông tin'
  ],
  'Đơn hàng quá ngày giao dự kiến': [
    'Chào hỏi và kết thúc cuộc gọi chuyên nghiệp',
    'Lắng nghe và làm rõ nhu cầu',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Khách muốn dời ngày nhận phòng': [
    'Chào hỏi và kết thúc cuộc gọi chuyên nghiệp',
    'Lắng nghe và làm rõ nhu cầu',
    'Giải thích rõ ràng, dễ hiểu'
  ],
  'Chủ cửa hàng lớn tuổi không in được hóa đơn': [
    'Lắng nghe và làm rõ nhu cầu',
    'Giải thích rõ ràng, dễ hiểu',
    'Xử lý khách bức xúc',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Hóa đơn tiền điện tăng gấp đôi': [
    'Lắng nghe và làm rõ nhu cầu',
    'Giải thích rõ ràng, dễ hiểu',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Chuyến bay bị hoãn 4 tiếng, khách có lịch họp gấp': [
    'Xử lý khách bức xúc',
    'Đưa giải pháp và cam kết cụ thể',
    'Tuân thủ chính sách và bảo mật thông tin'
  ],
  'Máy giặt hỏng lần 2, khách đòi đổi máy mới': [
    'Lắng nghe và làm rõ nhu cầu',
    'Xử lý khách bức xúc',
    'Từ chối khéo và báo tin không mong muốn',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Chuyển khoản 85 triệu bị trừ tiền nhưng người nhận chưa nhận': [
    'Xử lý khách bức xúc',
    'Giải thích rõ ràng, dễ hiểu',
    'Tuân thủ chính sách và bảo mật thông tin',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Mất mạng 3 ngày, kỹ thuật lỡ hẹn, khách dọa hủy hợp đồng': [
    'Xử lý khách bức xúc',
    'Lắng nghe và làm rõ nhu cầu',
    'Đưa giải pháp và cam kết cụ thể',
    'Tuân thủ chính sách và bảo mật thông tin',
    'Giữ chân khách muốn hủy'
  ],
  'Khách lớn tuổi bị từ chối bồi thường bảo hiểm sức khỏe': [
    'Chào hỏi và kết thúc cuộc gọi chuyên nghiệp',
    'Lắng nghe và làm rõ nhu cầu',
    'Giải thích rõ ràng, dễ hiểu',
    'Từ chối khéo và báo tin không mong muốn'
  ]
};
