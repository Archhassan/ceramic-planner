# مخطط السيراميك - Ceramic Tile Layout Planner

تطبيق ويب متكامل لتخطيط وتوزيع بلاط السيراميك على الجدران، مع دعم كامل للغة العربية واتجاه RTL.

## المميزات

- **تصميم تفاعلي**: معاينة مباشرة لتوزيع البلاط على الجدران مع ألوان مميزة لكل نوع (كامل، مقصوص، ديكور)
- **تقسيم ذكي**: محرك تخطيط يحسب التوزيع الأمثل للبلاط مع تقليل الهدر
- **محاذاة يدوية**: تحكم في المحاذاة الأفقية (يسار/وسط/يمين) والعمودية (أسفل/وسط/أعلى)
- **تغيير نوع البلاط**: انقر على أي بلاطة لتغييرها إلى بلاط عادي أو ديكور
- **جدول التقطيع**: عرض تفصيلي لكل جدار يشمل عدد القطع الكاملة والمقصوصة والمساحات
- **إدارة الجدران**: إضافة، نسخ، حذف، وتعديل أسماء وأبعاد الجدران
- **الفتحات**: دعم الأبواب والنوافذ مع حساب البلاط حولها
- **تصدير**: تصدير المخطط بصيغة PDF أو DXF
- **حفظ المشاريع**: حفظ واسترجاع المشاريع من قاعدة بيانات PostgreSQL

## التقنيات المستخدمة

### الواجهة الأمامية (Frontend)
- React 18 + TypeScript
- Tailwind CSS
- Shadcn/UI Components
- TanStack React Query
- Wouter (التوجيه)
- jsPDF (تصدير PDF)
- file-saver (تصدير DXF)

### الخادم (Backend)
- Express.js 5
- Node.js + TypeScript
- Drizzle ORM
- PostgreSQL

## التثبيت والتشغيل

### المتطلبات
- Node.js 18+
- PostgreSQL

### خطوات التثبيت

1. **استنساخ المشروع:**
```bash
git clone https://github.com/YOUR_USERNAME/ceramic-planner.git
cd ceramic-planner
```

2. **تثبيت الحزم:**
```bash
npm install
```

3. **إعداد قاعدة البيانات:**

أنشئ قاعدة بيانات PostgreSQL وعيّن متغير البيئة:
```bash
export DATABASE_URL="postgresql://user:password@localhost:5432/ceramic_planner"
```

4. **إنشاء الجداول:**
```bash
npm run db:push
```

5. **تشغيل التطبيق (وضع التطوير):**
```bash
npm run dev
```

التطبيق سيعمل على `http://localhost:5000`

### البناء للإنتاج

```bash
npm run build
npm start
```

## هيكل المشروع

```
├── client/                  # الواجهة الأمامية
│   ├── index.html
│   └── src/
│       ├── App.tsx          # التوجيه الرئيسي
│       ├── main.tsx         # نقطة الدخول
│       ├── index.css        # الأنماط والألوان
│       ├── components/
│       │   ├── Header.tsx   # شريط التنقل العلوي
│       │   └── ui/          # مكونات Shadcn/UI
│       ├── hooks/
│       │   ├── use-projects.ts  # هوكس إدارة المشاريع
│       │   └── use-toast.ts     # هوك الإشعارات
│       ├── lib/
│       │   ├── ceramic-core.ts  # محرك التخطيط + التصدير
│       │   ├── queryClient.ts   # إعدادات React Query
│       │   └── utils.ts         # أدوات مساعدة
│       └── pages/
│           ├── Editor.tsx   # صفحة المحرر الرئيسية
│           ├── Home.tsx     # صفحة المشاريع
│           └── not-found.tsx
├── server/                  # الخادم
│   ├── db.ts               # اتصال قاعدة البيانات
│   ├── index.ts            # نقطة دخول الخادم
│   ├── routes.ts           # مسارات API
│   ├── storage.ts          # طبقة التخزين
│   ├── static.ts           # خدمة الملفات الثابتة
│   └── vite.ts             # إعدادات Vite للتطوير
├── shared/                  # مشترك بين الواجهة والخادم
│   ├── schema.ts           # نموذج البيانات (Drizzle)
│   └── routes.ts           # تعريف مسارات API
├── script/
│   └── build.ts            # سكربت البناء
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
├── drizzle.config.ts
├── postcss.config.js
└── components.json
```

## API

| Method | Path | الوصف |
|--------|------|-------|
| GET | `/api/projects` | جلب جميع المشاريع |
| GET | `/api/projects/:id` | جلب مشروع واحد |
| POST | `/api/projects` | إنشاء مشروع جديد |
| PUT | `/api/projects/:id` | تحديث مشروع |

## الترخيص

MIT
