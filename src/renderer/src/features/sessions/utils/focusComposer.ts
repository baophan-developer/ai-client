/**
 * Điểm mở rộng cho F6: đưa focus vào ô soạn tin nhắn sau khi tạo/chọn session.
 *
 * Vùng composer của shell đã có `id="chat-composer-slot"` + `data-slot="composer"` (xem
 * `ChatPanelFrame`). F6 sẽ đặt ô nhập thật với `[data-composer-input]`; khi đó hàm này hoạt động mà
 * không cần sửa F5. Hiện chưa có input nên hàm là no-op an toàn.
 *
 * @example
 * ```ts
 * await createSession()
 * focusComposerSlot()
 * ```
 */
export function focusComposerSlot(): void {
    document.querySelector<HTMLElement>('#chat-composer-slot [data-composer-input]')?.focus()
}
