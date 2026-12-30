# AI Filter

Extension che nội dung AI trên YouTube, TikTok, Facebook (bản web).

## Cài để thử
1. Mở `chrome://extensions` (Edge: `edge://extensions`), bật Developer mode.
2. Chọn "Load unpacked" và trỏ vào thư mục `extension`.
3. Mở lại tab YouTube/TikTok/Facebook.

## Test
- `npm test`: bộ so khớp và kiến trúc (không cần cài gì thêm)
- `npm install && npx playwright install chromium && npm run test:e2e`: nạp extension thật, chạy trên trang giả lập

## Cách hoạt động
Che bài nếu: kênh nằm trong danh sách chặn, có nhãn AI, hoặc có từ khóa. Di chuột vào bài và bấm "Chặn video" hoặc "Chặn kênh".

## Giới hạn
- Trang thật đổi giao diện thì cần sửa selector và câu chữ nhãn trong `extension/filters.js`.
- Video AI không có nhãn, từ khóa và không bị người dùng chặn thì không lọc được.
- Chỉ lọc bài trong danh sách/bảng tin và Shorts, chưa lọc trang xem video YouTube.
- Nhãn chỉ nhận được khi nó hiện ngay trên bài.
- Danh sách lọc nằm trong extension, chưa cập nhật từ server.

## Đóng gói
`npm run package` (đủ 3 trang) hoặc `npm run package -- --youtube`. File zip nằm trong `dist/`.

## Thử nghiệm nhận diện bằng AI (`experiments/ai/`)
Chưa đủ tốt để phát hành, không nằm trong bản đóng gói. Chỉ kiểm video đang phát và gắn nhãn "Có thể là AI".

Repo không chứa model và bộ chạy. Cần tự đặt:
- `experiments/ai/model/`: `b-int8-oe.onnx` và `b-int8-oe.onnx.data`, chuyển từ [haywoodsloan/ai-image-detector-deploy](https://huggingface.co/haywoodsloan/ai-image-detector-deploy) (Apache 2.0): xuất ONNX, lượng tử hóa int8, tối ưu đồ thị và tách trọng số.
- `experiments/ai/vendor/`: `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` từ gói `onnxruntime-web`.

Sau đó `node experiments/ai/build.js` và nạp `experiments/ai/build`. Test e2e còn cần ảnh mẫu trong `experiments/ai/out/fixtures` (không kèm repo).
