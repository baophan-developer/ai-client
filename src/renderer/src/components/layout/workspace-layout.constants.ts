/**
 * Giới hạn bố cục Workspace: Session | Chat | Explorer | Code panel.
 *
 * Explorer nằm ngay cạnh code panel (bên trái nó). Ngưỡng overlay được suy ra từ các bề rộng tối
 * thiểu: 240 (Session) + 420 (Chat) + 200 (Explorer) + 340 (Code) + 3 divider × 8 = 1224px.
 * Dưới ngưỡng này code panel mở dạng overlay đè lên vùng chat thay vì chia cột.
 */
export const WORKSPACE_LAYOUT = {
    leftMinWidth: 240,
    leftDefaultWidth: 256,
    leftMaxWidth: 420,
    explorerMinWidth: 200,
    explorerDefaultWidth: 232,
    explorerMaxWidth: 360,
    centerMinWidth: 420,
    rightMinWidth: 340,
    rightDefaultWidth: 340,
    rightMaxWidth: 880,
    dividerSize: 8,
    keyboardStep: 16,
    overlayThresholdPx: 240 + 420 + 200 + 340 + 3 * 8
} as const
