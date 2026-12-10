/* إعدادات الربط بقاعدة البيانات
   المفتاح المنشور (publishable) ده آمن إنه يظهر في الصفحة: بيقرا المحتوى بس،
   والطلاب والنتايج محميّين بـ RLS وبيتعاملوا معاهم من الدوال بس. */
window.SUPABASE = {
  url: "https://afajaxgpdlxoxxtymuyx.supabase.co",
  key: "sb_publishable_Y00NbTKTgMU_zuwuW4HHTQ_cViH6o8O"
};

/* صياغة المدة بالعربي: 60 = ساعة، 90 = ساعة ونص… */
window.durText = function (m) {
  m = Number(m) || 0;
  if (m === 60) return "ساعة";
  if (m === 90) return "ساعة ونص";
  if (m === 120) return "ساعتين";
  if (m === 150) return "ساعتين ونص";
  if (m === 180) return "3 ساعات";
  if (m > 60 && m % 60 === 0) return (m / 60) + " ساعة";
  return m + " دقيقة";
};

/* صياغة الدرجات بالعربي */
window.marksText = function (n) {
  n = Number(n) || 1;
  if (n === 1) return "درجة واحدة";
  if (n === 2) return "درجتان";
  if (n <= 10) return n + " درجات";
  return n + " درجة";
};
