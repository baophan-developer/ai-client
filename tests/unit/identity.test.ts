import { describe, expect, it } from 'vitest'
import { APP_ID, PRODUCT_NAME } from '@main/app/app.constants'
import { isExpectedProductionUserDataPath, resolveUserDataPath } from '@main/app/identity'

describe('danh tính và tách dữ liệu dev/production (F8, A8)', () => {
    it('tên sản phẩm và appId đã chốt', () => {
        expect(PRODUCT_NAME).toBe('MintCode Agent')
        expect(APP_ID).toBe('com.mintcode.agent')
    })

    it('bản dev dùng thư mục có hậu tố -dev', () => {
        expect(resolveUserDataPath('/home/u/.config/MintCode Agent', false)).toBe(
            '/home/u/.config/MintCode Agent-dev'
        )
        expect(resolveUserDataPath('C:\\Users\\u\\AppData\\Roaming\\MintCode Agent\\', false)).toBe(
            'C:\\Users\\u\\AppData\\Roaming\\MintCode Agent-dev'
        )
    })

    it('bản production giữ đúng tên sản phẩm', () => {
        expect(resolveUserDataPath('/home/u/.config/MintCode Agent', true)).toBe(
            '/home/u/.config/MintCode Agent'
        )
        expect(isExpectedProductionUserDataPath('/x/MintCode Agent')).toBe(true)
        expect(isExpectedProductionUserDataPath('/x/MintCode Agent-dev')).toBe(false)
    })
})
