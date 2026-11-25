import type { TSkillIcon } from '@cio/utils/validation/skills';

export interface SampleSkill {
  name: string;
  category: string;
  icon: TSkillIcon;
  description: string;
  levelDescriptors: [string, string, string, string];
}

/** Starter skills the sample scenarios are graded on. Matched by name, so existing skills are reused as they are. */
export const PRACTICE_SAMPLE_SKILLS: SampleSkill[] = [
  {
    name: 'Lắng nghe và làm rõ nhu cầu',
    category: 'Giao tiếp',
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
    category: 'Giao tiếp',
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
    category: 'Giao tiếp',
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
    category: 'Xử lý',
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
    category: 'Bán hàng',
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
    name: 'Mở đầu và vượt qua từ chối',
    category: 'Bán hàng',
    icon: 'door-open',
    description: 'Giành được sự chú ý trong những giây đầu của cuộc gọi bán hàng và đi tiếp sau lời từ chối đầu tiên.',
    levelDescriptors: [
      'Đọc kịch bản một mạch; bỏ cuộc hoặc cố nói tiếp khi khách từ chối.',
      'Giới thiệu rõ mình là ai, nhưng chưa nêu được lợi ích cụ thể nên khách từ chối lần hai.',
      'Ghi nhận lời từ chối, nêu một lợi ích cụ thể cho đúng khách này và xin phép trước khi nói tiếp; khách đồng ý nghe.',
      'Biến lời từ chối thành câu hỏi khai thác nhu cầu, khách tự kể vấn đề và chủ động hỏi thêm về sản phẩm.'
    ]
  }
];

/** The skills each sample scenario is graded on, by scenario title and skill name. */
export const PRACTICE_SAMPLE_SCENARIO_SKILLS: Record<string, string[]> = {
  'Khách bức xúc vì cước phát sinh ngoài dự kiến': [
    'Xử lý khách bức xúc',
    'Lắng nghe và làm rõ nhu cầu',
    'Đưa giải pháp và cam kết cụ thể'
  ],
  'Khách đòi hủy dịch vụ ngay lập tức': ['Giữ chân khách muốn hủy', 'Lắng nghe và làm rõ nhu cầu'],
  'Khách phân vân chưa biết chọn gói cước nào': ['Lắng nghe và làm rõ nhu cầu', 'Giải thích rõ ràng, dễ hiểu'],
  'Telesale: khách từ chối ngay câu đầu tiên': ['Mở đầu và vượt qua từ chối', 'Lắng nghe và làm rõ nhu cầu'],
  'Khách lớn tuổi không rành thao tác trên ứng dụng': ['Giải thích rõ ràng, dễ hiểu', 'Lắng nghe và làm rõ nhu cầu'],
  'Khiếu nại lần hai – đã hứa nhưng chưa xử lý': ['Xử lý khách bức xúc', 'Đưa giải pháp và cam kết cụ thể']
};
