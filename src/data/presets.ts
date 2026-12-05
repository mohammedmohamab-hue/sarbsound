import { ScriptTemplate } from '../types';

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: 'three-second-cut',
    title: 'The 3-Second Hook Cut',
    category: 'Editing Pacing',
    hookText:
      'إذا المشاهد ما انشد للفيديو حقك في أول ثلاث ثواني، صدقني ما راح يكمل ولا يشوف باقي الـ Timeline مهما تعبت عليه!',
    bodyText:
      'أغلب صناع المحتوى يضيعون البداية بمقدمات طويلة أو فواصل صمت ميتة. بدل كذا، افتح مباشرة بـ J-Cut سريع يدخل فيه الصوت قبل الصورة بربع ثانية، وقص كل نفس زايد في الـ Audio Track. بعدها غيّر الزاوية أو أضف B-Roll حاد مع Sound Effect خفيف يعيد انتباه العين. بهذي الحركة البسيطة، الـ Retention عندك يقفز بشكل واضح من أول فيديو.',
    englishTranslation:
      'If your viewer is not hooked in the first three seconds, trust me they will never watch the rest of your timeline no matter how hard you worked on it! Most creators waste the opener with slow intros or dead silence. Instead, open straight with a tight J-Cut where audio leads picture by a quarter second, and trim every dead breath on the audio track. Then switch angles or drop crisp B-Roll with a subtle sound effect to reset visual attention. With that single move, your retention jumps noticeably from the very first upload.',
  },
  {
    id: 'color-grading-cinema',
    title: 'Color Grading Without Overdoing It',
    category: 'Color',
    hookText:
      'تحس إنك لما تحط LUT جاهز على الفيديو يطلع شكله رخيص ومصطنع؟ السبب إنك تبدأ بالتلوين قبل ما تضبط الـ Color Correction!',
    bodyText:
      'القاعدة الذهبية في الـ DaVinci Resolve أو Premiere Pro واضحة جداً: أول خطوة توازن الـ Exposure والـ White Balance وتخلي ألوان البشرة طبيعية تماماً. بعد ما تصير الصورة نظيفة ومتوازنة، هنا بس تبدأ مرحلة الـ Color Grading وتضيف الطابع السينمائي بنسبة ثلاثين بالمئة فقط مو مية بالمئة. الفخامة دايم في التفاصيل الدقيقة، مو في الألوان الفاقعة.',
    englishTranslation:
      'Feel like slapping a preset LUT on your footage makes it look cheap and artificial? That is because you are grading before doing proper Color Correction! The golden rule in DaVinci Resolve or Premiere Pro is simple: first balance your Exposure and White Balance so skin tones look completely natural. Only once the image is clean and neutral do you move to Color Grading and dial in your cinematic look at thirty percent intensity—not one hundred. Cinema lives in subtle precision, not loud saturation.',
  },
  {
    id: 'sound-design-secret',
    title: 'Sound Design Beats Expensive Cameras',
    category: 'Audio',
    hookText:
      'تقدر تصور بأغلى كاميرا Cinema في السوق، بس إذا الصوت عندك ضعيف المشاهد بيقفل الفيديو خلال ثواني!',
    bodyText:
      'العقل البشري يسامح صورة متوسطة، لكنه مستحيل يسامح صوت مزعج أو جاف. عشان كذا، قبل ما تفكر تطور عدستك، ركّز على ثلاث أشياء في الـ Mix: نظّف الضوضاء بـ EQ ذكي، اضغط الصوت بـ Compressor ناعم يعطي حضور دافئ، وابنِ طبقات Sound Design خفيفة من Whoosh و Room Tone تربط بين المشاهد. وقتها حتى تصوير الجوال بيطلع وكأنه إنتاج استوديو احترافي.',
    englishTranslation:
      'You can shoot on the most expensive cinema camera on the market, yet if your audio is weak, viewers swipe away in seconds! The human brain forgives average visuals, never harsh or hollow audio. So before upgrading your lens, nail three essentials in your mix: clean room noise with surgical EQ, shape presence with a smooth compressor, and layer subtle Sound Design—whooshes and room tone—to glue scenes together. Do that and even smartphone footage feels like a full studio production.',
  },
  {
    id: 'export-settings-reels',
    title: 'Sharp Exports for Reels & Shorts',
    category: 'Workflow',
    hookText:
      'تصوّر بجودة 4K وتمنتج لساعات، وأول ما ترفع الفيديو على YouTube أو Instagram يطلع مضغوط ومغبّش؟ الغلط غالباً في إعدادات الـ Export!',
    bodyText:
      'المنصات تضغط أي ملف يتجاوز الحد المثالي للـ Bitrate بشكل عشوائي يدمر التفاصيل. الحل العملي إنك تصدّر بدقة 1080 في 1920 على كودك H.264، وتثبت الـ Target Bitrate بين عشرة واثنا عشر ميجابت، وتفعّل خيار Render at Maximum Depth. كذا تضمن إن الخوارزمية ما تعيد ضغط الفيديو بقسوة، وتوصل الحدة والألوان للجمهور بنفس الجودة اللي شفتها على شاشتك.',
    englishTranslation:
      'You shoot in 4K and edit for hours, then the second you upload it turns blurry and crushed? The culprit is almost always your Export settings! Social platforms aggressively re-compress files that overshoot their target bitrate ceiling. The practical fix is exporting at 1080 by 1920 in H.264, locking Target Bitrate between 10 and 12 Mbps, and enabling Render at Maximum Depth. That keeps compression gentle so sharpness and color land on your audience’s screen just like your monitor.',
  },
];

export const ADAPTER_STARTER_TOPICS: Array<{
  label: string;
  prompt: string;
}> = [
  {
    label: 'Speed Ramping Flow',
    prompt:
      'Explain how to use Keyframes and Optical Flow to create smooth Speed Ramps between B-Roll shots without jittery frames.',
  },
  {
    label: 'Proxy Editing Workflow',
    prompt:
      'Explain how creating low-res ProRes Proxy files stops timeline lag when editing heavy 4K 10-bit footage on a laptop, while still exporting in full 4K.',
  },
  {
    label: 'Lighting on a Budget',
    prompt:
      'Explain the 3-point lighting setup (Key Light, Fill, Rim Light) and why contrast and shadow shape matter more than flooding the room with bright lights.',
  },
  {
    label: 'Retention Storytelling',
    prompt:
      'Explain the Hook-Setup-Payoff structure for 45-second video editing tutorials so viewers watch all the way to the final before-and-after reveal.',
  },
];
