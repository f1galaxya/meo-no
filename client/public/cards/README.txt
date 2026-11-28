Hướng dẫn nạp artwork riêng cho lá bài Mèo Nổ Võ Lâm (116 lá):

1. Chuẩn tệp: WebP `512×512` (1:1), đặt trong `client/public/cards/<cardType>.webp`.
2. Nếu thêm ảnh nguồn (PNG/JPG/WebP) hoặc chỉnh ảnh môi trường trong `client/public/environments/`:
   - Chạy `python scripts/sync_card_art.py --import <duong_dan_anh> <cardType>` để crop/nén chuẩn `512×512` WebP và tự động cập nhật `client/generatedCardImages.ts`.
   - Hoặc chạy `npm.cmd run sync:cards -- --sync-envs` để đồng bộ lại 9 lá Môi Trường + manifest.
3. Lá nào chưa có file `.webp` trong `AVAILABLE_CARD_IMAGES` sẽ tự hiển thị artwork SVG mặc định theo vai trò.
4. Prompt chuẩn & ý tưởng đầy đủ cho 116 lá nằm tại `docs/card-art-prompt-bible.md`.
5. Sau khi cập nhật ảnh mới, chạy lại `npm.cmd run build` (nếu phục vụ qua `npm.cmd start`).
