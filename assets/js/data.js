/* بيانات المنصة (النسخة الأصلية / Seed).
   نفس الشكل اللي لوحة التحكم بتحفظه، واللي هيتحوّل لجدول في قاعدة البيانات بعدين:
     subject  →  اسم المادة والصف والمعلّم
     chapters →  الأبواب، وكل باب فيه lessons
     lesson   →  العنوان، المدة، الملخص، الشرح، النقاط، الفيديو، الملف، والأسئلة
     question →  نص السؤال، 4 اختيارات، رقم الإجابة الصح، وسبب الإجابة

   ملاحظة: التعديل الحقيقي بيحصل من admin.html وبيتحفظ في المتصفح (Content)،
   والصفحات بتقرا منه. لو مفيش تعديل محفوظ، بترجع للبيانات اللي هنا. */

window.SEED = {
  version: 1,
  subject: {
    name: "الأحياء والجيولوجيا",
    grade: "الصف الثالث الثانوي",
    teacher: "Mr. Abdelnasser Hanafy",
    latin: "Abdelnasser Hanafy"
  },
  chapters: []
};

var ORDINALS = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];

/* خمسة أسئلة تجريبية — كل درس بيبدأ بيهم وبيتعدّلوا من لوحة التحكم */
window.DEMO_QUESTIONS = [
  { q: "إيه الهدف الأساسي من ملف الدرس المرفق؟",
    options: ["مراجعة النقاط المهمة بعد مشاهدة الفيديو", "استبدال فيديو الشرح بالكامل", "حفظ درجات الطلاب", "تسجيل حضور الطلاب"],
    correct: 0, why: "الملف مكمّل للفيديو: بيرجّعك للنقاط والجداول بسرعة قبل الامتحان." },
  { q: "أول مرة تشاهد فيها فيديو الدرس، الأفضل إنك:",
    options: ["تشاهد الفيديو كامل مرة واحدة تفهم منها الفكرة العامة", "تقفز على آخر الفيديو", "تكتب كل كلمة بيقولها المعلّم حرفيًا", "تبدأ بالامتحان قبل الفيديو"],
    correct: 0, why: "المشاهدة الكاملة الأولى بتبني الصورة العامة، والتفاصيل بتيجي في المراجعة." },
  { q: "بعد ما تخلص الدرس، إيه اللي يثبّت الفهم أكتر؟",
    options: ["حل امتحان الدرس ومراجعة الإجابات الغلط", "إعادة الفيديو من البداية عدة مرات", "قراءة عنوان الدرس بس", "الانتظار لحد الحصة الجاية"],
    correct: 0, why: "الامتحان بيوريك بالظبط الجزء اللي فهمته غلط، فتراجع عليه هو بس." },
  { q: "إزاي تعرف إنك خلّصت الدرس بالكامل؟",
    options: ["تكون شفت الفيديو + قرأت الشرح والملف + حلّيت الامتحان", "تكون فتحت صفحة الدرس بس", "تكون شفت أول دقيقتين", "تكون حمّلت الملف من غير ما تفتحه"],
    correct: 0, why: "الدرس مكوّن من كذا جزء، والامتحان هو اللي بيقفل الدايرة." },
  { q: "إمتى أفضل وقت لمراجعة الدرس؟",
    options: ["بعد مشاهدته بمدة قصيرة، وبعدين مرة تانية قبل الحصة", "بعد شهر من مشاهدته", "وقت الامتحان النهائي بس", "مفيش داعي للمراجعة"],
    correct: 0, why: "المراجعة القريبة بتثبّت المعلومة، والمراجعة قبل الحصة بترجّعها." }
];

(function seed() {
  for (var c = 1; c <= 3; c++) {
    var chapter = {
      id: "ch" + c,
      title: "الباب " + ORDINALS[c - 1],
      note: "وصف قصير للباب، يُستبدل بوصف الباب الحقيقي من المنهج.",
      lessons: []
    };
    for (var i = 1; i <= 3; i++) {
      chapter.lessons.push({
        id: "ch" + c + "-l" + i,
        title: "الدرس " + ORDINALS[i - 1] + " · عنوان الدرس هنا",
        minutes: 14 + (i - 1) * 4,
        summary: "ملخص قصير للدرس في سطرين، يُستبدل بملخص الدرس الحقيقي.",
        body: [
          "هنا يكتب شرح الدرس كامل: التعريفات، والخطوات، والأمثلة، وكل اللي الطالب محتاج يفهمه من الفيديو، بنفس ترتيب الفيديو.",
          "النص ده مؤقت للعرض بس، ومش محتوى المنهج. في النسخة النهائية بيتكتب هنا شرح «" + chapter.title + " / الدرس " + ORDINALS[i - 1] + "» كامل، وبعده النقاط المهمة والملاحظات اللي المعلّم عايز الطالب يفتكرها."
        ],
        points: ["تعريف المصطلحات الأساسية في الدرس", "شرح الخطوات بالترتيب", "مثال محلول على الدرس", "ملاحظات وأخطاء شائعة"],
        video: { provider: "youtube", id: "" },
        file: { url: "" },
        questions: JSON.parse(JSON.stringify(window.DEMO_QUESTIONS))
      });
    }
    window.SEED.chapters.push(chapter);
  }
})();

/* ---------- واجهة قراءة المحتوى (بتقرا من Content لو فيه تعديل محفوظ) ---------- */
window.PLATFORM = {
  teacher: "Mr. Abdelnasser Hanafy",
  subject: "الأحياء والجيولوجيا",
  grade: "الصف الثالث الثانوي",
  role: "منصة الأحياء والجيولوجيا · الصف الثالث الثانوي",
  /* بيضيف أرقام الباب والدرس (n) عشان الصفحات تعرضها من غير ما تحسبها */
  current: function () {
    var c = (window.REMOTE && window.REMOTE.ready && window.REMOTE.content)
      ? window.REMOTE.content
      : (window.Content && window.Content.get ? window.Content.get() : window.SEED);
    if (!(c && c.chapters && c.chapters.length)) c = window.SEED;
    c.chapters.forEach(function (ch, ci) {
      ch.n = ci + 1;
      (ch.lessons || []).forEach(function (l, li) { l.n = li + 1; });
    });
    return c;
  },
  chapters: function () { return this.current().chapters; },
  meta: function () {
    var c = this.current();
    return c.subject || window.SEED.subject;
  },
  chapter: function (id) {
    var list = this.chapters();
    return list.find(function (x) { return x.id === id; }) || list[0];
  },
  flat: function () {
    var out = [];
    this.chapters().forEach(function (ch) {
      (ch.lessons || []).forEach(function (l) { out.push({ chapter: ch, lesson: l }); });
    });
    return out;
  },
  locate: function (chapterId, lessonId) {
    var all = this.flat();
    var i = all.findIndex(function (x) { return x.chapter.id === chapterId && x.lesson.id === lessonId; });
    if (i < 0) i = 0;
    return { all: all, index: i, chapter: all[i] ? all[i].chapter : null, lesson: all[i] ? all[i].lesson : null };
  },
  counts: function () {
    var lessons = 0;
    this.chapters().forEach(function (c) { lessons += (c.lessons || []).length; });
    return { chapters: this.chapters().length, lessons: lessons };
  }
};
