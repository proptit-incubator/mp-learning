# Kỹ năng và AI Coach

## Cấu hình

Áp dụng migration trước khi chạy API. Đặt `LEARNING_SKILLS_PILOT` trên API theo dạng JSON. Khóa ngoài cùng là ID tổ chức. Để `gradingRevisions` rỗng trong giai đoạn QA đối chiếu.

```json
{
  "10000000-0000-4000-8000-000000000001": {
    "roleIds": ["10000000-0000-4000-8000-000000000002"],
    "gradingRevisions": []
  }
}
```

Mở **Coach Studio** trong trang quản trị **Luyện gọi AI**. L&D đặt tên Coach, nhập hướng dẫn huấn luyện và chọn khóa học kèm trích đoạn SOP hoặc FAQ đã duyệt. Xem bản nháp trước khi công bố. Coach chỉ nhận trích đoạn gắn với khóa học đã công bố, được liên kết với kỹ năng đang luyện và người học có thể truy cập. Khi rút hoặc sửa học liệu, công bố bản cập nhật cùng lúc.

Có thể dùng `LEARNING_COACH_APPROVED_SOURCES` làm dữ liệu khởi tạo trước khi có bản công bố đầu tiên từ Studio. Mỗi mục gồm `courseId` và `excerpt`.

```json
{
  "10000000-0000-4000-8000-000000000001": [
    {
      "courseId": "10000000-0000-4000-8000-000000000003",
      "excerpt": "Thay bằng trích đoạn đã được L&D duyệt từ khóa học."
    }
  ]
}
```

AI Coach dùng chính sách AI sẵn có của tổ chức. Giọng nói tiếng Việt dùng các dịch vụ STT/TTS đang được cấu hình cho Luyện gọi AI. Tin nhắn và giọng nói của Coach nằm trong bộ nhớ của trang khi người học đang sử dụng. Người học có thể xóa nội dung hoặc rời trang để kết thúc buổi luyện.

## Đối chiếu với QA

1. Gắn kỹ năng vào tình huống và duyệt mô tả hành vi ở bốn mức. Nếu cần, nhập tối đa năm lỗi nghiêm trọng trong tình huống luyện gọi, mỗi dòng một hành vi có thể xác định từ lời thoại.
2. QA chấm ít nhất 30 lượt cho mỗi nhóm. Dùng nhiều tình huống, độ khó, cách nói và ví dụ có lỗi nghiêm trọng. Mở **Phiên bản tiêu chí để QA đối chiếu** tại kết quả mỗi lượt.
3. Thêm mã phiên bản 64 ký tự của các cấu hình đạt ít nhất 80% đồng thuận ở quyết định đạt chuẩn và phát hiện đủ lỗi nghiêm trọng đã gắn nhãn vào `gradingRevisions`. Rút mã cũ khi thay tiêu chí hoặc đổi mô hình chấm, rồi đối chiếu lại trước khi thêm mã mới.
4. Kiểm tra hồ sơ mẫu có ít nhất ba lượt hợp lệ từ hai tình huống khác nhau. Đối chiếu mức và nguồn với trang Kỹ năng của đội.

Để danh sách mã phiên bản trống khi QA chưa xác nhận cấu hình chấm. Nhân viên vẫn có thể dùng hồ sơ kỹ năng và AI Coach.
