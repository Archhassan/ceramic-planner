import { useProjects, useCreateProject } from "@/hooks/use-projects";
import { Link, useLocation } from "wouter";
import { Plus, FileText, Loader2, Calendar, Layers } from "lucide-react";
import { Header } from "@/components/Header";
import { format } from "date-fns";
import { ar } from "date-fns/locale";

export default function Home() {
  const { data: projects, isLoading } = useProjects();
  const { mutate: createProject, isPending } = useCreateProject();
  const [, setLocation] = useLocation();

  const handleCreateNew = () => {
    // Default initial data for a new project
    const defaultData = {
      walls: [{ id: crypto.randomUUID(), name: "جدار 1", widthCm: 300, heightCm: 240, openings: [] }],
      tile: { id: "t1", name: "بلاطة قياس", wCm: 60, hCm: 30, pricePerM2: 50, allowRotate: true },
      useDecor: false,
      decor: { id: "d1", name: "لوح ديكور", wCm: 120, hCm: 240, pricePerM2: 120, noSmallCutsUnderCm: 10 },
      groutCm: 0.2,
      minPieceCm: 5,
      preferReuse: true
    };

    createProject(
      { name: "مشروع جديد " + new Date().toLocaleDateString('ar-SA'), data: defaultData },
      { onSuccess: (data) => setLocation(`/project/${data.id}`) }
    );
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      
      <main className="flex-1 max-w-7xl mx-auto px-4 py-8 w-full">
        <div className="flex justify-between items-end mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground">مشاريع السيراميك</h1>
            <p className="text-muted-foreground mt-2">إدارة وتصميم مخططات توزيع السيراميك للجدران</p>
          </div>
          <button
            onClick={handleCreateNew}
            disabled={isPending}
            className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-bold shadow-lg shadow-primary/25 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 disabled:opacity-50"
          >
            {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
            مشروع جديد
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="bg-card border border-border border-dashed rounded-3xl p-12 text-center shadow-sm">
            <div className="bg-primary/5 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="w-10 h-10 text-primary opacity-80" />
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">لا توجد مشاريع</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              ابدأ بإنشاء مشروع جديد لتصميم وتوزيع السيراميك على الجدران وحساب التكلفة.
            </p>
            <button
              onClick={handleCreateNew}
              disabled={isPending}
              className="px-6 py-3 bg-primary/10 text-primary rounded-xl font-bold hover:bg-primary/20 transition-colors"
            >
              إنشاء المشروع الأول
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => (
              <Link 
                key={project.id} 
                href={`/project/${project.id}`}
                className="group bg-card rounded-2xl p-6 border border-border shadow-sm hover:shadow-xl hover:border-primary/30 transition-all duration-300 block"
              >
                <div className="flex justify-between items-start mb-4">
                  <div className="bg-primary/10 p-3 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors duration-300 text-primary">
                    <Layers className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-medium px-2.5 py-1 bg-secondary text-secondary-foreground rounded-full">
                    رقم #{project.id}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors">
                  {project.name}
                </h3>
                
                <div className="flex items-center gap-4 mt-6 text-sm text-muted-foreground border-t border-border pt-4">
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>{(project.data as any)?.walls?.length || 0} جدران</span>
                  </div>
                  {/* Ideally we'd show created date, but schema doesn't have it. We use ID as proxy or static icon */}
                  <div className="flex items-center gap-1.5 ms-auto">
                     <span className="text-primary font-medium group-hover:underline">فتح المشروع &larr;</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
