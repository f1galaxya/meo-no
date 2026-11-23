# Mèo Nổ 💣🐱

Web game Mèo Nổ chơi online cùng bạn bè qua mạng LAN (hoặc triển khai trên server Node.js).

## Yêu cầu môi trường

Nếu terminal chưa nhận `node` / `npm.cmd`, thêm thư mục Node portable vào `PATH` trước khi chạy:

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
```

## Chạy ở chế độ phát triển (2 terminal)

Mở 2 cửa sổ terminal tại thư mục `c:\ws\meo-no`:

- **Terminal 1 (Server Socket.IO, cổng 3000):**
  ```powershell
  npm.cmd run dev:server
  ```
- **Terminal 2 (Client Vite, cổng 5173):**
  ```powershell
  npm.cmd run dev:client
  ```

## Chơi cùng bạn bè trong mạng LAN

1. Xem địa chỉ IP LAN được in ra khi chạy `dev:server` hoặc `dev:client` (ví dụ `192.168.1.15`).
2. Bạn bè cùng mạng Wi-Fi / LAN mở trình duyệt vào địa chỉ:
   `http://<LAN-IP>:5173`
3. Nếu **Windows Firewall** hiện thông báo hỏi quyền truy cập mạng, hãy tích chọn cho phép trên mạng riêng (**Private networks**).

## Lệnh kiểm tra

- `npm.cmd test` — chạy unit test với Vitest
- `npm.cmd run typecheck` — kiểm tra kiểu TypeScript
- `npm.cmd run build` — kiểm tra kiểu và build bản production vào `dist/`
