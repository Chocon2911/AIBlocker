# AIBlocker

Extension che nội dung AI trên YouTube, TikTok, Facebook (bản web).

## Cài để thử
1. Mở `chrome://extensions` (Edge: `edge://extensions`), bật Developer mode.
2. Chọn "Load unpacked" và trỏ vào thư mục `extension`.
3. Mở lại tab YouTube/TikTok/Facebook.

## Test
`node --test`

## Cách hoạt động
Che bài nếu: kênh nằm trong danh sách chặn, có nhãn AI, hoặc có từ khóa. Di chuột vào bài và bấm "Đây là AI" để chặn kênh đó.

## Giới hạn
- Selector và câu chữ của nhãn trong `extension/filters.js` chưa được kiểm tra trên trang thật.
- Chỉ lọc bài trong danh sách/bảng tin và Shorts, chưa lọc trang xem video YouTube.
- Nhãn chỉ nhận được khi nó hiện ngay trên bài.
- Danh sách lọc nằm trong extension, chưa cập nhật từ server.
