/* Cấu hình Hana Dul. Để trống mục nào thì tính năng đó tự ẩn, web vẫn chạy bình thường. */
window.HANADUL_CONFIG = {
  // Google Analytics 4, dạng "G-XXXXXXXXXX". Trống = không đo.
  gaId: 'G-KV20QCEH0G',

  // Form nhận email báo bài mới và cảm nhận người học. Chọn 1 trong 2:
  //  - Formspree:   { type: 'formspree', url: 'https://formspree.io/f/xxxxxxx' }
  //  - Google Form: { type: 'google', url: 'https://docs.google.com/forms/d/e/<id>/formResponse',
  //                   fields: { email: 'entry.111', name: 'entry.222', message: 'entry.333', kind: 'entry.444' } }
  // null = ẩn form email.
  form: { type: 'formspree', url: 'https://formspree.io/f/mljbpgrp' },

  // Link nhóm Zalo / trang Facebook. Trống = ẩn nút.
  zaloUrl: '',
  facebookUrl: '',

  // Gợi ý sản phẩm ở màn kết quả bài học và đề thi thử. url trống = mục đó không hiện ở đâu cả; dán link https vào là hiện.
  //  - own: true   = sản phẩm của chính Hana Dul, ghi "Sản phẩm của Hana Dul".
  //  - không có own = link tiếp thị liên kết, web tự ghi "Quảng cáo" và câu nói rõ có hoa hồng.
  //  - levels: chỉ hiện ở các cấp này (sc1, sc2, tc3, tc4, cc5 = bài học; topik1, topik2 = đề thi thử). Bỏ trống = mọi cấp.
  promos: [
    { id: 'anki', own: true, icon: '🗂️', levels: ['sc1', 'sc2', 'topik1'],
      url: 'https://script.google.com/macros/s/AKfycbzOU6jy08QrvzAZ7jIlLROracyVX4Rb_ZAnnQOycrpdUgvpqSc-hdVeJ4Mek2xI0E28/exec?p=anki',
      title: 'Bộ thẻ Anki 755 từ TOPIK I', text: 'Mỗi từ có âm Hán Việt và câu ví dụ kèm bản dịch. Giá 99.000đ.', cta: 'Xem bộ thẻ' },
    { id: 'italki', icon: '🗣️', url: 'https://www.italki.com/affshare?ref=af34879467',
      title: 'Luyện nói 1-1 với gia sư tiếng Hàn', text: 'Tự chọn gia sư và giờ học trên italki.', cta: 'Xem gia sư' },
    { id: 'shopee', icon: '📚', url: '',
      title: 'Sách luyện thi TOPIK', text: 'Sách giấy bán trên Shopee.', cta: 'Xem sách' }
  ],

  // Tài khoản (đăng nhập Google/email, đồng bộ tiến độ) qua Supabase. Hướng dẫn: supabase/README.md.
  // supabaseUrl: "Project URL", dạng https://xxxx.supabase.co
  // supabaseKey: khóa CÔNG KHAI (Publishable key "sb_publishable_…" hoặc anon key). KHÔNG BAO GIỜ dán secret / service_role key.
  // Để trống = không có nút đăng nhập, tiến độ chỉ lưu trên máy như cũ.
  supabaseUrl: 'https://xwlsuzfpcdkvakkijwzg.supabase.co',
  supabaseKey: 'sb_publishable_dJzFwnyAEcQkx2S_sdVtEw_GUiQbCnu'
};
