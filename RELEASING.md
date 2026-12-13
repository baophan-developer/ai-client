# Release checklist — MintCode Agent

Quy trình phát hành thủ công (không auto-update, không publish tự động).

## 1. Trước khi build

- [ ] Chốt `version` trong `package.json` (nguồn duy nhất của phiên bản).
- [ ] Xác nhận `productName: MintCode Agent`, `appId: com.mintcode.agent`, executable
      `mintcode-agent` trong `package.json` + `electron-builder.yml`. **Không đổi sau khi phát hành.**
- [ ] Thay icon placeholder bằng bộ icon MintCode chính thức (`build/icon.ico`, `.icns`, `.png`).
- [ ] Chạy đầy đủ: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`.
- [ ] Đọc lại `.agent/plans/security-audit.md` và xác nhận không có thay đổi bề mặt IPC/preload ngoài
      các guard test đã cập nhật.

## 2. Build từng nền tảng

| Nền tảng | Lệnh                  | Artifact                                             |
| -------- | --------------------- | ---------------------------------------------------- |
| Windows  | `npm run build:win`   | `dist/mintcode-agent-<version>-setup.exe` (NSIS x64) |
| macOS    | `npm run build:mac`   | `dist/mintcode-agent-<version>.dmg`, `.zip`          |
| Linux    | `npm run build:linux` | `dist/mintcode-agent-<version>.AppImage`, `.deb`     |

- Build trên đúng nền tảng: macOS cần macOS; installer Windows nên build trên Windows.
- Ghi lại kích thước artifact và checksum (`sha256sum`/`Get-FileHash`) vào release notes.

## 3. Smoke test trên bản ĐÓNG GÓI (bắt buộc từng nền tảng)

- [ ] Cài/chạy lần đầu: tạo đúng thư mục `userData` (`MintCode Agent`), không có dữ liệu dev.
- [ ] Lưu API Key → khởi động lại → trạng thái vẫn "đã cấu hình". Linux: kiểm tra có keyring; nếu
      không, app phải từ chối lưu và không fallback plaintext.
- [ ] Gửi tin nhắn có stream; đóng app giữa stream → mở lại: dữ liệu hợp lệ, tin nhắn `interrupted`.
- [ ] Mở **Trợ giúp → Mở thư mục nhật ký**: mở đúng `userData/logs`, không có nội dung tin nhắn.
- [ ] Font UI, Geist Mono và font KaTeX hiển thị; không có vi phạm CSP trong console; không có
      request mạng ngoài NVIDIA API.
- [ ] Nút sao chép mã hoạt động; liên kết mở qua hộp thoại xác nhận.
- [ ] DevTools/Reload không truy cập được (menu không có; F12 không mở).
- [ ] Mở instance thứ hai: cửa sổ hiện có được focus, không có writer thứ hai.
- [ ] Di chuyển/resize/maximize → khởi động lại: cửa sổ khôi phục đúng; kích thước tối thiểu 960×600.
- [ ] Thoát khi đang stream: app thoát trong vài giây, không treo; dữ liệu đã flush.
- [ ] Gỡ cài đặt: ghi nhận dữ liệu người dùng còn lại ở đâu (electron-builder không xóa `userData`).

## 4. Ký và notarize (khi có chứng chỉ)

- **Windows:** ký bằng chứng chỉ code-signing (EV hoặc OV) qua `win.certificateSubjectName` /
  biến môi trường của electron-builder; unsigned build bị SmartScreen cảnh báo.
- **macOS:** cần Apple Developer ID + notarization (`mac.notarize` với Apple ID/team); unsigned/chưa
  notarize bị Gatekeeper chặn. Keychain có thể nhắc quyền khi app bị rebuild/re-sign.
- **Linux:** ký AppImage/deb bằng GPG nếu phát hành qua repository; không ảnh hưởng `safeStorage`.

Không commit chứng chỉ, mật khẩu hay `APPLE_ID` vào repo.

## 5. Sau khi phát hành

- [ ] Lưu artifact + checksum.
- [ ] Ghi chú thay đổi (nếu có `CHANGELOG`).
- [ ] Kiểm tra lại đường dẫn `userData` trong README khớp bản build thực tế.
