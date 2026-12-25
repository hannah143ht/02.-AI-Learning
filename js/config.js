// ============================================================================
// Cấu hình Supabase cho GitHub Pages
// ============================================================================
// Hướng dẫn:
// 1. Tạo project miễn phí tại https://supabase.com
// 2. Vào Project Settings -> API để lấy Project URL và anon public key
// 3. Điền 2 giá trị đó vào bên dưới rồi push lên GitHub Pages.
//    (Lưu ý: anon key là public key được bảo vệ bởi Row Level Security trong schema.sql)
// 4. Bạn cũng có thể nhập trực tiếp trên giao diện web ở mục "Cài đặt Sync" để thử nghiệm.

window.APP_CONFIG = {
  SUPABASE_URL: 'https://nfyhtzzbylftujtbqwqb.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_zxPdFAh67S5d_uQbY-EBVA_LSFR5LQp', // CHỈ dán Publishable key (sb_publishable_...) hoặc anon public key (eyJ...), KHÔNG dán sb_secret_...
  APP_VERSION: '1.0.0',
  STORAGE_KEY: 'ai_agent_hub_state_v1'
};
