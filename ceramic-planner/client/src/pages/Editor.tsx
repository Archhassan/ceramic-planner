import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useParams } from "wouter";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { v4 as uuidv4 } from "uuid";
import { 
  layoutWallSmart, 
  calcCost, 
  exportWallToDXF, 
  exportWallToPDF, 
  formatM2FromCm2,
  type Wall,
  type TileSpec,
  type DecorPanelSpec,
  type ProjectData,
  type LayoutResult,
  type CutPiece
} from "@/lib/ceramic-core";
import { Header } from "@/components/Header";
import { 
  Save, Download, FileText, Settings, Layout, Search, ArrowRight, Loader2,
  Plus, Trash2, Maximize, AlignLeft, AlignCenter, AlignRight, ArrowDown, ArrowUp, Copy,
  Eye, Table, Edit3, Check, X, Grid3X3
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Editor() {
  const { id } = useParams();
  const projectId = parseInt(id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const { data: project, isLoading } = useProject(projectId);
  const { mutate: updateProject, isPending: isSaving } = useUpdateProject();

  const [projectName, setProjectName] = useState("");
  const [walls, setWalls] = useState<Wall[]>([]);
  const [selectedWallId, setSelectedWallId] = useState<string>("");
  const [tile, setTile] = useState<TileSpec>({} as TileSpec);
  const [useDecor, setUseDecor] = useState(false);
  const [decor, setDecor] = useState<DecorPanelSpec>({} as DecorPanelSpec);
  const [groutCm, setGroutCm] = useState(0.2);
  const [minPieceCm, setMinPieceCm] = useState(5);
  const [preferReuse, setPreferReuse] = useState(true);

  const [layouts, setLayouts] = useState<Record<string, LayoutResult>>({});
  const globalPoolRef = useRef<CutPiece[]>([]);
  
  const [tileOverrides, setTileOverrides] = useState<Record<string, "tile" | "decor">>({});
  const [selectedTile, setSelectedTile] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"preview" | "table">("preview");
  const [editingWallId, setEditingWallId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ name: string; widthCm: number; heightCm: number }>({ name: "", widthCm: 0, heightCm: 0 });

  useEffect(() => {
    if (project && project.data) {
      const data = project.data as unknown as ProjectData;
      setProjectName(project.name);
      setWalls(data.walls || []);
      if (data.walls?.length > 0 && !selectedWallId) {
        setSelectedWallId(data.walls[0].id);
      }
      setTile(data.tile);
      setUseDecor(data.useDecor || false);
      setDecor(data.decor);
      setGroutCm(data.groutCm ?? 0.2);
      setMinPieceCm(data.minPieceCm ?? 5);
      setPreferReuse(data.preferReuse ?? true);
    }
  }, [project]);

  useEffect(() => {
    if (!walls.length || !tile.wCm) return;
    const newLayouts: Record<string, LayoutResult> = {};
    const pool: CutPiece[] = [];
    for (const w of walls) {
      const lr = layoutWallSmart(
        w, tile, useDecor ? decor : null, pool, { groutCm, minPieceCm, preferReuse }
      );
      
      const placedWithOverrides = lr.placed.map((r) => {
        const key = `${w.id}-${r.xCm.toFixed(1)}_${r.yCm.toFixed(1)}_${r.wCm.toFixed(1)}_${r.hCm.toFixed(1)}`;
        const override = tileOverrides[key];
        if (override) {
          return { ...r, kind: override as any };
        }
        return r;
      });
      
      const recomputedStats = {
        totalTiles: placedWithOverrides.length,
        newTiles: lr.stats.newTiles,
        reusedPieces: lr.stats.reusedPieces,
        cuts: placedWithOverrides.filter(p => p.kind === "cut").length,
        coveredAreaCm2: placedWithOverrides.reduce((s, p) => s + p.wCm * p.hCm, 0)
      };
      
      newLayouts[w.id] = { ...lr, placed: placedWithOverrides, stats: recomputedStats };
      pool.push(...lr.cutPiecesPool);
    }
    globalPoolRef.current = pool;
    setLayouts(newLayouts);
  }, [walls, tile, useDecor, decor, groutCm, minPieceCm, preferReuse, tileOverrides]);

  const selectedWall = useMemo(() => walls.find(w => w.id === selectedWallId) ?? walls[0], [walls, selectedWallId]);
  const lrSelected = layouts[selectedWall?.id ?? ""] ?? null;
  const totalCost = useMemo(() => calcCost(walls, layouts, tile, useDecor ? decor : null), [walls, layouts, tile, decor, useDecor]);

  const handleSave = () => {
    const dataToSave: ProjectData = { walls, tile, useDecor, decor, groutCm, minPieceCm, preferReuse };
    updateProject(
      { id: projectId, name: projectName, data: dataToSave },
      { 
        onSuccess: () => toast({ title: "تم الحفظ", description: "تم حفظ بيانات المشروع بنجاح" }),
        onError: () => toast({ title: "خطأ", description: "فشل حفظ المشروع", variant: "destructive" })
      }
    );
  };

  const handleTileClick = (wallId: string, tileIndex: number) => {
    const lr = layouts[wallId];
    if (!lr) return;
    const r = lr.placed[tileIndex];
    if (!r) return;
    const key = `${wallId}-${r.xCm.toFixed(1)}_${r.yCm.toFixed(1)}_${r.wCm.toFixed(1)}_${r.hCm.toFixed(1)}`;
    setSelectedTile(key);
  };

  const changeTileType = (newType: "tile" | "decor") => {
    if (!selectedTile) return;
    if (newType === "decor" && !useDecor) {
      toast({ title: "تنبيه", description: "يجب تفعيل خيار الديكور أولاً", variant: "destructive" });
      return;
    }
    setTileOverrides(prev => ({
      ...prev,
      [selectedTile]: newType
    }));
  };

  const addWall = () => {
    const newId = uuidv4();
    setWalls(prev => [...prev, { id: newId, name: `جدار ${prev.length + 1}`, widthCm: 300, heightCm: 240, openings: [] }]);
    setSelectedWallId(newId);
  };

  const duplicateWall = () => {
    if (!selectedWall) return;
    const newId = uuidv4();
    const duplicatedWall: Wall = {
      ...selectedWall,
      id: newId,
      name: `${selectedWall.name} (نسخة)`,
      openings: selectedWall.openings.map(op => ({ ...op, id: uuidv4() }))
    };
    setWalls(prev => [...prev, duplicatedWall]);
    setSelectedWallId(newId);
    toast({ title: "تم النسخ", description: "تم نسخ الجدار بنجاح" });
  };

  const removeWall = (wallId: string) => {
    setWalls(prev => {
      const filtered = prev.filter(w => w.id !== wallId);
      if (selectedWallId === wallId && filtered.length > 0) {
        setSelectedWallId(filtered[0].id);
      }
      return filtered;
    });
  };

  const updateWall = (patch: Partial<Wall>) => {
    if (!selectedWall) return;
    setWalls(prev => prev.map(w => w.id === selectedWall.id ? { ...w, ...patch } : w));
  };

  const updateWallById = (wallId: string, patch: Partial<Wall>) => {
    setWalls(prev => prev.map(w => w.id === wallId ? { ...w, ...patch } : w));
  };

  const addOpening = (kind: "door" | "window") => {
    if (!selectedWall) return;
    const op = {
      id: uuidv4(), kind, offsetCm: 50,
      widthCm: kind === "door" ? 90 : 120,
      sillHeightCm: kind === "window" ? 90 : undefined,
      heightCm: kind === "window" ? 120 : 210,
    };
    updateWall({ openings: [...selectedWall.openings, op] });
  };

  const removeOpening = (id: string) => {
    if (!selectedWall) return;
    updateWall({ openings: selectedWall.openings.filter(o => o.id !== id) });
  };

  const startEditWall = (wall: Wall) => {
    setEditingWallId(wall.id);
    setEditForm({ name: wall.name, widthCm: wall.widthCm, heightCm: wall.heightCm });
  };

  const confirmEditWall = () => {
    if (!editingWallId) return;
    updateWallById(editingWallId, editForm);
    setEditingWallId(null);
    toast({ title: "تم التحديث", description: "تم تحديث بيانات الجدار" });
  };

  const cancelEditWall = () => {
    setEditingWallId(null);
  };

  const scalePx = 1.5;

  const getWallStats = (wallId: string) => {
    const lr = layouts[wallId];
    if (!lr) return { fullTiles: 0, cutTiles: 0, decorTiles: 0, fullArea: 0, cutArea: 0, decorArea: 0, cutDetails: [] as { wCm: number; hCm: number; count: number }[] };
    
    const fullTiles = lr.placed.filter(p => p.kind === "tile").length;
    const cutTiles = lr.placed.filter(p => p.kind === "cut").length;
    const decorTiles = lr.placed.filter(p => p.kind === "decor").length;
    const fullArea = lr.placed.filter(p => p.kind === "tile").reduce((s, p) => s + p.wCm * p.hCm, 0);
    const cutArea = lr.placed.filter(p => p.kind === "cut").reduce((s, p) => s + p.wCm * p.hCm, 0);
    const decorArea = lr.placed.filter(p => p.kind === "decor").reduce((s, p) => s + p.wCm * p.hCm, 0);
    
    const cutMap = new Map<string, { wCm: number; hCm: number; count: number }>();
    lr.placed.filter(p => p.kind === "cut").forEach(p => {
      const key = `${p.wCm.toFixed(1)}x${p.hCm.toFixed(1)}`;
      const existing = cutMap.get(key);
      if (existing) {
        existing.count++;
      } else {
        cutMap.set(key, { wCm: p.wCm, hCm: p.hCm, count: 1 });
      }
    });
    
    return { fullTiles, cutTiles, decorTiles, fullArea, cutArea, decorArea, cutDetails: Array.from(cutMap.values()) };
  };

  const totalStats = useMemo(() => {
    let fullTiles = 0, cutTiles = 0, decorTiles = 0, fullArea = 0, cutArea = 0, decorArea = 0;
    walls.forEach(w => {
      const s = getWallStats(w.id);
      fullTiles += s.fullTiles;
      cutTiles += s.cutTiles;
      decorTiles += s.decorTiles;
      fullArea += s.fullArea;
      cutArea += s.cutArea;
      decorArea += s.decorArea;
    });
    return { fullTiles, cutTiles, decorTiles, fullArea, cutArea, decorArea };
  }, [walls, layouts]);

  if (isLoading) return <div className="h-screen flex items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>;
  if (!project) return <div className="p-8 text-center">مشروع غير موجود</div>;

  return (
    <div className="h-screen flex flex-col bg-background">
      <Header />
      
      {/* Toolbar */}
      <div className="bg-card border-b border-border px-4 py-3 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center gap-4">
          <button onClick={() => setLocation("/")} className="p-2 text-muted-foreground hover:bg-secondary rounded-lg transition-colors" data-testid="button-back">
            <ArrowRight className="w-5 h-5" />
          </button>
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="text-xl font-bold bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-primary/20 rounded px-2 py-1 w-64"
            placeholder="اسم المشروع..."
            data-testid="input-project-name"
          />
          
          <div className="flex bg-secondary rounded-lg p-1 gap-1">
            <button 
              onClick={() => setViewMode("preview")}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${viewMode === "preview" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="button-view-preview"
            >
              <Eye className="w-4 h-4" /> معاينة
            </button>
            <button 
              onClick={() => setViewMode("table")}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${viewMode === "table" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="button-view-table"
            >
              <Table className="w-4 h-4" /> جدول التقطيع
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => selectedWall && lrSelected && exportWallToPDF(selectedWall, lrSelected.placed, selectedWall.name)}
            disabled={!lrSelected}
            className="flex items-center gap-2 px-4 py-2 bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-lg text-sm font-medium transition-colors"
            data-testid="button-export-pdf"
          >
            <FileText className="w-4 h-4" /> PDF
          </button>
          <button 
            onClick={() => selectedWall && lrSelected && exportWallToDXF(selectedWall, lrSelected.placed, selectedWall.name)}
            disabled={!lrSelected}
            className="flex items-center gap-2 px-4 py-2 bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-lg text-sm font-medium transition-colors"
            data-testid="button-export-dxf"
          >
            <Download className="w-4 h-4" /> DXF
          </button>
          <div className="w-px h-6 bg-border mx-1"></div>
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg text-sm font-bold shadow-md shadow-primary/20 transition-all hover:-translate-y-0.5"
            data-testid="button-save"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            حفظ المشروع
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* RIGHT SIDEBAR (Controls) */}
        <aside className="w-96 bg-card border-l border-border flex flex-col z-10 overflow-y-auto">
          <div className="p-6 space-y-8">
            
            {/* Wall Selector */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-lg flex items-center gap-2"><Layout className="w-5 h-5 text-primary"/> الجدار الحالي</h3>
                <div className="flex gap-1">
                  <button onClick={addWall} className="text-primary hover:bg-primary/10 p-1.5 rounded-md transition-colors" title="إضافة جدار جديد" data-testid="button-add-wall"><Plus className="w-5 h-5"/></button>
                  <button onClick={duplicateWall} className="text-primary hover:bg-primary/10 p-1.5 rounded-md transition-colors" title="نسخ الجدار الحالي" data-testid="button-duplicate-wall"><Copy className="w-5 h-5"/></button>
                  {walls.length > 1 && (
                    <button onClick={() => removeWall(selectedWallId)} className="text-destructive hover:bg-destructive/10 p-1.5 rounded-md transition-colors" title="حذف الجدار" data-testid="button-delete-wall"><Trash2 className="w-5 h-5"/></button>
                  )}
                </div>
              </div>
              <select
                value={selectedWallId}
                onChange={(e) => setSelectedWallId(e.target.value)}
                className="w-full bg-secondary border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none font-medium"
                data-testid="select-wall"
              >
                {walls.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>

              {selectedWall && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs text-muted-foreground font-medium mb-1 block">اسم الجدار</label>
                    <input type="text" value={selectedWall.name} onChange={e => updateWall({name: e.target.value})} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary transition-all" data-testid="input-wall-name"/>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-muted-foreground font-medium mb-1 block">عرض الجدار (سم)</label>
                      <input type="number" value={selectedWall.widthCm} onChange={e => updateWall({widthCm: Number(e.target.value)})} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary transition-all" data-testid="input-wall-width"/>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-medium mb-1 block">ارتفاع الجدار (سم)</label>
                      <input type="number" value={selectedWall.heightCm} onChange={e => updateWall({heightCm: Number(e.target.value)})} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary transition-all" data-testid="input-wall-height"/>
                    </div>
                  </div>

                  {/* Alignment Controls */}
                  <div className="bg-secondary/30 rounded-lg p-4 border border-border/50">
                    <h4 className="text-xs font-bold text-foreground mb-3">محاذاة البلاط</h4>
                    
                    <div className="space-y-2">
                      <div>
                        <label className="text-[10px] text-muted-foreground font-medium mb-2 block">المحاذاة الأفقية</label>
                        <div className="flex gap-2">
                          <button
                            onClick={() => updateWall({alignmentH: "left"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentH === "left" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-left"
                          >
                            <AlignLeft className="w-4 h-4" /> يسار
                          </button>
                          <button
                            onClick={() => updateWall({alignmentH: "center"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentH === "center" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-center"
                          >
                            <AlignCenter className="w-4 h-4" /> وسط
                          </button>
                          <button
                            onClick={() => updateWall({alignmentH: "right"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentH === "right" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-right"
                          >
                            <AlignRight className="w-4 h-4" /> يمين
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] text-muted-foreground font-medium mb-2 block">المحاذاة العمودية</label>
                        <div className="flex gap-2">
                          <button
                            onClick={() => updateWall({alignmentV: "bottom"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentV === "bottom" || !selectedWall.alignmentV ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-bottom"
                          >
                            <ArrowDown className="w-4 h-4" /> أسفل
                          </button>
                          <button
                            onClick={() => updateWall({alignmentV: "middle"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentV === "middle" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-middle"
                          >
                            <AlignCenter className="w-4 h-4" /> وسط
                          </button>
                          <button
                            onClick={() => updateWall({alignmentV: "top"})}
                            className={`flex-1 py-2 px-2 rounded-md border transition-all flex items-center justify-center gap-1 text-xs font-medium ${selectedWall.alignmentV === "top" ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}
                            data-testid="button-align-top"
                          >
                            <ArrowUp className="w-4 h-4" /> أعلى
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <hr className="border-border" />

            {/* Openings */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-lg flex items-center gap-2"><Maximize className="w-5 h-5 text-primary"/> الفتحات</h3>
              </div>
              <div className="flex gap-3 mb-4">
                <button onClick={() => addOpening("door")} className="flex-1 py-2 border border-border rounded-lg hover:border-primary hover:text-primary transition-colors text-sm font-medium" data-testid="button-add-door">
                  + إضافة باب
                </button>
                <button onClick={() => addOpening("window")} className="flex-1 py-2 border border-border rounded-lg hover:border-primary hover:text-primary transition-colors text-sm font-medium" data-testid="button-add-window">
                  + إضافة نافذة
                </button>
              </div>

              <div className="space-y-3">
                {selectedWall?.openings.map(op => (
                  <div key={op.id} className="bg-secondary/50 rounded-xl p-4 border border-border relative group">
                    <button onClick={() => removeOpening(op.id)} className="absolute top-3 left-3 text-muted-foreground hover:text-destructive transition-colors" data-testid={`button-remove-opening-${op.id}`}>
                      <Trash2 className="w-4 h-4"/>
                    </button>
                    <div className="font-bold text-sm mb-3 text-foreground">{op.kind === "door" ? "باب" : "نافذة"}</div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">إزاحة عن اليسار (سم)</label>
                        <input type="number" value={op.offsetCm} onChange={e => updateWall({ openings: selectedWall.openings.map(o => o.id === op.id ? { ...o, offsetCm: Number(e.target.value) } : o) })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs"/>
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">العرض (سم)</label>
                        <input type="number" value={op.widthCm} onChange={e => updateWall({ openings: selectedWall.openings.map(o => o.id === op.id ? { ...o, widthCm: Number(e.target.value) } : o) })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs"/>
                      </div>
                      {op.kind === "window" && (
                        <div>
                          <label className="text-[11px] text-muted-foreground mb-1 block">ارتفاع العتبة (سم)</label>
                          <input type="number" value={op.sillHeightCm ?? 90} onChange={e => updateWall({ openings: selectedWall.openings.map(o => o.id === op.id ? { ...o, sillHeightCm: Number(e.target.value) } : o) })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs"/>
                        </div>
                      )}
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">الارتفاع (سم)</label>
                        <input type="number" value={op.heightCm ?? (op.kind==="window"?120:210)} onChange={e => updateWall({ openings: selectedWall.openings.map(o => o.id === op.id ? { ...o, heightCm: Number(e.target.value) } : o) })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs"/>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <hr className="border-border" />

            {/* Tile Settings */}
            <section>
              <h3 className="font-bold text-lg flex items-center gap-2 mb-4"><Settings className="w-5 h-5 text-primary"/> إعدادات البلاط</h3>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="text-xs text-muted-foreground font-medium mb-1 block">العرض (سم)</label>
                    <input type="number" value={tile.wCm || 0} onChange={e => setTile(t => ({...t, wCm: Number(e.target.value)}))} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" data-testid="input-tile-width"/>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium mb-1 block">الارتفاع (سم)</label>
                    <input type="number" value={tile.hCm || 0} onChange={e => setTile(t => ({...t, hCm: Number(e.target.value)}))} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" data-testid="input-tile-height"/>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium mb-1 block">مسافة الجراوت (سم)</label>
                    <input type="number" step="0.1" value={groutCm} onChange={e => setGroutCm(Number(e.target.value))} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" data-testid="input-grout"/>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium mb-1 block">سعر المتر المربع</label>
                    <input type="number" value={tile.pricePerM2 || 0} onChange={e => setTile(t => ({...t, pricePerM2: Number(e.target.value)}))} className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" data-testid="input-tile-price"/>
                  </div>
              </div>
              
              <div className="mt-4 flex flex-col gap-3">
                <label className="flex items-center gap-3 text-sm font-medium cursor-pointer">
                  <input type="checkbox" checked={tile.allowRotate || false} onChange={e => setTile(t => ({...t, allowRotate: e.target.checked}))} className="w-4 h-4 rounded text-primary focus:ring-primary accent-primary" data-testid="checkbox-rotate"/>
                  السماح بدوران البلاط
                </label>
                <label className="flex items-center gap-3 text-sm font-medium cursor-pointer">
                  <input type="checkbox" checked={useDecor} onChange={e => setUseDecor(e.target.checked)} className="w-4 h-4 rounded text-primary focus:ring-primary accent-primary" data-testid="checkbox-decor"/>
                  استخدام ألواح الديكور
                </label>
              </div>

              {useDecor && (
                <div className="mt-4 bg-accent/5 rounded-xl p-4 border border-accent/20">
                  <h4 className="font-bold text-sm mb-3 text-accent-foreground">إعدادات الديكور</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">العرض (سم)</label>
                      <input type="number" value={decor.wCm || 0} onChange={e => setDecor(d => ({...d, wCm: Number(e.target.value)}))} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs" data-testid="input-decor-width"/>
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">الارتفاع (سم)</label>
                      <input type="number" value={decor.hCm || 0} onChange={e => setDecor(d => ({...d, hCm: Number(e.target.value)}))} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-xs" data-testid="input-decor-height"/>
                    </div>
                  </div>
                </div>
              )}
            </section>

          </div>
        </aside>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 canvas-bg overflow-auto relative p-8">
          
          {viewMode === "preview" ? (
            /* ========== PREVIEW MODE ========== */
            <div className="flex justify-center">
              {selectedWall && lrSelected ? (
                <div className="bg-card p-6 rounded-2xl shadow-xl border border-border/50 h-fit max-w-full">
                  
                  <div className="flex justify-between items-end mb-6">
                    <div>
                      <h2 className="text-2xl font-bold" data-testid="text-wall-name">{selectedWall.name}</h2>
                      <p className="text-muted-foreground text-sm mt-1">
                        {selectedWall.widthCm}سم عرض × {selectedWall.heightCm}سم ارتفاع
                      </p>
                    </div>
                    <div className="text-left bg-primary/5 px-4 py-2 rounded-xl">
                      <div className="text-xs text-muted-foreground mb-1">التكلفة التقريبية للمشروع</div>
                      <div className="text-xl font-bold text-primary" data-testid="text-total-cost">{totalCost.toFixed(2)} ريال</div>
                    </div>
                  </div>

                  {/* The Grid Visualization */}
                  <div 
                    className="relative border-2 border-slate-800 bg-white shadow-inner mx-auto overflow-hidden"
                    style={{
                      width: selectedWall.widthCm * scalePx,
                      height: selectedWall.heightCm * scalePx,
                      backgroundImage: `linear-gradient(to right, #f1f5f9 1px, transparent 1px), linear-gradient(to bottom, #f1f5f9 1px, transparent 1px)`,
                      backgroundSize: `${10 * scalePx}px ${10 * scalePx}px`
                    }}
                    data-testid="canvas-wall"
                  >
                    {/* Openings */}
                    {selectedWall.openings.map(op => {
                      const y = op.kind === "window" ? (op.sillHeightCm ?? 90) : 0;
                      const h = op.heightCm ?? (op.kind === "window" ? 120 : 210);
                      return (
                        <div
                          key={op.id}
                          className="absolute border-2 border-dashed border-slate-400 bg-slate-200/50 backdrop-blur-sm z-20 flex items-center justify-center shadow-inner"
                          style={{
                            left: op.offsetCm * scalePx,
                            bottom: y * scalePx,
                            width: op.widthCm * scalePx,
                            height: h * scalePx,
                          }}
                        >
                          <span className="bg-white/80 px-2 py-1 rounded text-xs font-bold text-slate-600 shadow-sm">
                            {op.kind === "door" ? "باب" : "نافذة"}
                          </span>
                        </div>
                      );
                    })}

                    {/* Tiles */}
                    {lrSelected.placed.map((r, i) => {
                      let bgClass = "bg-slate-100";
                      let borderClass = "border-slate-300";
                      
                      if (r.kind === "decor") {
                        bgClass = "bg-primary/10";
                        borderClass = "border-primary/30";
                      } else if (r.kind === "cut") {
                        bgClass = "bg-accent/20";
                        borderClass = "border-accent/50";
                      }

                      const tileKey = `${selectedWall?.id}-${r.xCm.toFixed(1)}_${r.yCm.toFixed(1)}_${r.wCm.toFixed(1)}_${r.hCm.toFixed(1)}`;
                      const isSelected = selectedTile === tileKey;

                      const style: any = {
                        left: r.xCm * scalePx,
                        bottom: r.yCm * scalePx,
                        width: r.wCm * scalePx,
                        height: r.hCm * scalePx,
                      };
                      if (r.kind === "cut") {
                        style.backgroundImage = `repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(245, 158, 11, 0.1) 4px, rgba(245, 158, 11, 0.1) 8px)`;
                      }

                      return (
                        <div
                          key={i}
                          onClick={() => handleTileClick(selectedWall?.id || "", i)}
                          className={`absolute border box-border z-10 transition-all cursor-pointer ${isSelected ? "ring-2 ring-yellow-400 border-yellow-400" : "hover:brightness-95"} ${bgClass} ${borderClass}`}
                          style={style}
                          title={`النوع: ${r.kind === 'tile' ? 'بلاط كامل' : r.kind === 'cut' ? 'قطعة مقصوصة' : 'ديكور'} | الأبعاد: ${r.wCm.toFixed(1)}×${r.hCm.toFixed(1)}`}
                          data-testid={`tile-${i}`}
                        />
                      );
                    })}
                  </div>

                  {/* Stats Footer */}
                  <div className="mt-8 space-y-4">
                    <div className="grid grid-cols-5 gap-3">
                      <div className="bg-secondary/50 p-4 rounded-xl border border-border text-center">
                        <div className="text-2xl font-black text-foreground mb-1" data-testid="text-total-tiles">{lrSelected.stats.totalTiles}</div>
                        <div className="text-xs text-muted-foreground font-medium">إجمالي القطع</div>
                        <div className="text-[10px] text-muted-foreground">(كاملة + مقصوصة)</div>
                      </div>
                      <div className="bg-secondary/50 p-4 rounded-xl border border-border text-center">
                        <div className="text-2xl font-black text-foreground mb-1" data-testid="text-full-tiles">{lrSelected.placed.filter(p=>p.kind==="tile").length}</div>
                        <div className="text-xs text-muted-foreground font-medium">بلاط كامل</div>
                      </div>
                      <div className="bg-secondary/50 p-4 rounded-xl border border-border text-center">
                        <div className="text-2xl font-black text-accent mb-1" data-testid="text-cut-tiles">{lrSelected.stats.cuts}</div>
                        <div className="text-xs text-muted-foreground font-medium">قطع مقصوصة</div>
                      </div>
                      <div className="bg-secondary/50 p-4 rounded-xl border border-border text-center">
                        <div className="text-2xl font-black text-primary mb-1" data-testid="text-decor-tiles">{lrSelected.placed.filter(p=>p.kind==="decor").length}</div>
                        <div className="text-xs text-muted-foreground font-medium">ألواح ديكور</div>
                      </div>
                      <div className="bg-secondary/50 p-4 rounded-xl border border-border text-center">
                        <div className="text-2xl font-black text-foreground mb-1" data-testid="text-area">{formatM2FromCm2(lrSelected.stats.coveredAreaCm2)}</div>
                        <div className="text-xs text-muted-foreground font-medium">المساحة (م²)</div>
                      </div>
                    </div>

                    {selectedTile && (
                      <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-4">
                        <h4 className="font-bold text-sm text-yellow-900 dark:text-yellow-100 mb-3">تحديد نوع البلاطة المختارة</h4>
                        <div className="flex gap-2">
                          <button
                            onClick={() => changeTileType("tile")}
                            className="flex-1 py-2 px-3 rounded-lg border-2 transition-all text-sm font-medium"
                            style={{
                              borderColor: tileOverrides[selectedTile] === "tile" ? "#3b82f6" : "#e5e7eb",
                              backgroundColor: tileOverrides[selectedTile] === "tile" ? "#eff6ff" : "transparent",
                              color: tileOverrides[selectedTile] === "tile" ? "#1e40af" : "#666"
                            }}
                            data-testid="button-set-tile"
                          >
                            بلاط عادي
                          </button>
                          <button
                            onClick={() => changeTileType("decor")}
                            className="flex-1 py-2 px-3 rounded-lg border-2 transition-all text-sm font-medium"
                            style={{
                              borderColor: tileOverrides[selectedTile] === "decor" ? "#8b5cf6" : "#e5e7eb",
                              backgroundColor: tileOverrides[selectedTile] === "decor" ? "#f3f0ff" : "transparent",
                              color: tileOverrides[selectedTile] === "decor" ? "#6d28d9" : "#666"
                            }}
                            data-testid="button-set-decor"
                          >
                            ديكور
                          </button>
                          <button
                            onClick={() => {
                              const newOverrides = { ...tileOverrides };
                              delete newOverrides[selectedTile];
                              setTileOverrides(newOverrides);
                            }}
                            className="py-2 px-3 rounded-lg border border-border text-sm font-medium hover:bg-secondary transition-colors"
                            data-testid="button-clear-override"
                          >
                            إلغاء التحديد
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="m-auto text-muted-foreground flex flex-col items-center gap-4">
                  <Search className="w-12 h-12 opacity-20" />
                  <p>قم بإضافة جدار وإعدادات البلاط للبدء</p>
                </div>
              )}
            </div>

          ) : (
            /* ========== TABLE MODE ========== */
            <div className="max-w-6xl mx-auto space-y-6">
              
              {/* Summary Cards */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center">
                      <Grid3X3 className="w-5 h-5 text-slate-600" />
                    </div>
                    <div>
                      <div className="text-2xl font-black" data-testid="text-summary-full">{totalStats.fullTiles}</div>
                      <div className="text-xs text-muted-foreground">بلاط عادي كامل</div>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">المساحة: {(totalStats.fullArea / 10000).toFixed(2)} م²</div>
                </div>
                <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center">
                      <Settings className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <div className="text-2xl font-black text-amber-600" data-testid="text-summary-cut">{totalStats.cutTiles}</div>
                      <div className="text-xs text-muted-foreground">قطع مقصوصة</div>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">المساحة: {(totalStats.cutArea / 10000).toFixed(2)} م²</div>
                </div>
                <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Maximize className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="text-2xl font-black text-primary" data-testid="text-summary-decor">{totalStats.decorTiles}</div>
                      <div className="text-xs text-muted-foreground">ألواح ديكور</div>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">المساحة: {(totalStats.decorArea / 10000).toFixed(2)} م²</div>
                </div>
              </div>

              {/* Walls Table */}
              <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
                <div className="flex items-center justify-between p-5 border-b border-border">
                  <h3 className="font-bold text-lg flex items-center gap-2">
                    <Layout className="w-5 h-5 text-primary" /> جدول الجدران والقياسات
                  </h3>
                  <button 
                    onClick={addWall}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
                    data-testid="button-table-add-wall"
                  >
                    <Plus className="w-4 h-4" /> إضافة جدار
                  </button>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="table-walls">
                    <thead className="bg-secondary/50">
                      <tr>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">#</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">اسم الجدار</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">العرض (سم)</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">الارتفاع (سم)</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">المساحة (م²)</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">بلاط كامل</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">قطع مقصوصة</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">ديكور</th>
                        <th className="text-right px-4 py-3 font-bold text-muted-foreground">الفتحات</th>
                        <th className="text-center px-4 py-3 font-bold text-muted-foreground">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {walls.map((w, idx) => {
                        const stats = getWallStats(w.id);
                        const isEditing = editingWallId === w.id;
                        
                        return (
                          <tr key={w.id} className={`border-b border-border/50 hover:bg-secondary/20 transition-colors ${selectedWallId === w.id ? "bg-primary/5" : ""}`} data-testid={`row-wall-${idx}`}>
                            <td className="px-4 py-3 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <input 
                                  type="text" 
                                  value={editForm.name} 
                                  onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                                  className="w-full bg-background border border-primary rounded px-2 py-1 text-sm"
                                  data-testid="input-edit-wall-name"
                                />
                              ) : (
                                <span className="font-medium">{w.name}</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <input 
                                  type="number" 
                                  value={editForm.widthCm} 
                                  onChange={e => setEditForm(f => ({ ...f, widthCm: Number(e.target.value) }))}
                                  className="w-20 bg-background border border-primary rounded px-2 py-1 text-sm"
                                  data-testid="input-edit-wall-width"
                                />
                              ) : (
                                <span>{w.widthCm}</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <input 
                                  type="number" 
                                  value={editForm.heightCm} 
                                  onChange={e => setEditForm(f => ({ ...f, heightCm: Number(e.target.value) }))}
                                  className="w-20 bg-background border border-primary rounded px-2 py-1 text-sm"
                                  data-testid="input-edit-wall-height"
                                />
                              ) : (
                                <span>{w.heightCm}</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-medium">{((w.widthCm * w.heightCm) / 10000).toFixed(2)}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">{stats.fullTiles}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700">{stats.cutTiles}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">{stats.decorTiles}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-muted-foreground">{w.openings.length} فتحة</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-center gap-1">
                                {isEditing ? (
                                  <>
                                    <button onClick={confirmEditWall} className="p-1.5 text-green-600 hover:bg-green-50 rounded transition-colors" title="تأكيد" data-testid="button-confirm-edit">
                                      <Check className="w-4 h-4" />
                                    </button>
                                    <button onClick={cancelEditWall} className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors" title="إلغاء" data-testid="button-cancel-edit">
                                      <X className="w-4 h-4" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button 
                                      onClick={() => { setSelectedWallId(w.id); setViewMode("preview"); }} 
                                      className="p-1.5 text-primary hover:bg-primary/10 rounded transition-colors" 
                                      title="معاينة"
                                      data-testid={`button-preview-wall-${idx}`}
                                    >
                                      <Eye className="w-4 h-4" />
                                    </button>
                                    <button 
                                      onClick={() => startEditWall(w)} 
                                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors" 
                                      title="تعديل"
                                      data-testid={`button-edit-wall-${idx}`}
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button 
                                      onClick={() => {
                                        const newId = uuidv4();
                                        const dup: Wall = { ...w, id: newId, name: `${w.name} (نسخة)`, openings: w.openings.map(o => ({ ...o, id: uuidv4() })) };
                                        setWalls(prev => [...prev, dup]);
                                        toast({ title: "تم النسخ", description: `تم نسخ ${w.name}` });
                                      }}
                                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded transition-colors" 
                                      title="نسخ"
                                      data-testid={`button-copy-wall-${idx}`}
                                    >
                                      <Copy className="w-4 h-4" />
                                    </button>
                                    {walls.length > 1 && (
                                      <button 
                                        onClick={() => removeWall(w.id)} 
                                        className="p-1.5 text-destructive hover:bg-destructive/10 rounded transition-colors" 
                                        title="حذف"
                                        data-testid={`button-delete-wall-${idx}`}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-secondary/30 font-bold">
                      <tr>
                        <td className="px-4 py-3" colSpan={4}>الإجمالي ({walls.length} جدران)</td>
                        <td className="px-4 py-3">{(walls.reduce((s, w) => s + w.widthCm * w.heightCm, 0) / 10000).toFixed(2)}</td>
                        <td className="px-4 py-3">{totalStats.fullTiles}</td>
                        <td className="px-4 py-3">{totalStats.cutTiles}</td>
                        <td className="px-4 py-3">{totalStats.decorTiles}</td>
                        <td className="px-4 py-3">{walls.reduce((s, w) => s + w.openings.length, 0)} فتحة</td>
                        <td className="px-4 py-3"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Cut Details Per Wall */}
              {walls.map((w, wIdx) => {
                const stats = getWallStats(w.id);
                if (stats.cutDetails.length === 0 && stats.decorTiles === 0 && stats.fullTiles === 0) return null;
                
                return (
                  <div key={w.id} className="bg-card rounded-xl border border-border shadow-sm overflow-hidden" data-testid={`section-wall-details-${wIdx}`}>
                    <div className="flex items-center justify-between p-5 border-b border-border">
                      <h3 className="font-bold text-base flex items-center gap-2">
                        <Grid3X3 className="w-4 h-4 text-primary" />
                        تفاصيل التقطيع - {w.name}
                        <span className="text-xs text-muted-foreground font-normal">({w.widthCm}×{w.heightCm} سم)</span>
                      </h3>
                      <button 
                        onClick={() => { setSelectedWallId(w.id); setViewMode("preview"); }}
                        className="flex items-center gap-1 text-primary text-xs font-medium hover:underline"
                        data-testid={`link-preview-wall-${wIdx}`}
                      >
                        <Eye className="w-3 h-3" /> معاينة الجدار
                      </button>
                    </div>

                    <div className="p-5">
                      <div className="grid grid-cols-3 gap-3 mb-4">
                        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 text-center">
                          <div className="text-lg font-black">{stats.fullTiles}</div>
                          <div className="text-[10px] text-muted-foreground">بلاط كامل ({tile.wCm}×{tile.hCm})</div>
                          <div className="text-[10px] text-muted-foreground mt-1">{(stats.fullArea / 10000).toFixed(3)} م²</div>
                        </div>
                        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 text-center">
                          <div className="text-lg font-black text-amber-700">{stats.cutTiles}</div>
                          <div className="text-[10px] text-muted-foreground">قطع مقصوصة</div>
                          <div className="text-[10px] text-muted-foreground mt-1">{(stats.cutArea / 10000).toFixed(3)} م²</div>
                        </div>
                        <div className="bg-primary/5 rounded-lg p-3 text-center">
                          <div className="text-lg font-black text-primary">{stats.decorTiles}</div>
                          <div className="text-[10px] text-muted-foreground">ألواح ديكور</div>
                          <div className="text-[10px] text-muted-foreground mt-1">{(stats.decorArea / 10000).toFixed(3)} م²</div>
                        </div>
                      </div>

                      {stats.cutDetails.length > 0 && (
                        <div>
                          <h4 className="text-xs font-bold text-muted-foreground mb-2">تفاصيل القطع المقصوصة:</h4>
                          <table className="w-full text-xs">
                            <thead className="bg-amber-50/50 dark:bg-amber-900/10">
                              <tr>
                                <th className="text-right px-3 py-2 font-bold text-muted-foreground">#</th>
                                <th className="text-right px-3 py-2 font-bold text-muted-foreground">العرض (سم)</th>
                                <th className="text-right px-3 py-2 font-bold text-muted-foreground">الارتفاع (سم)</th>
                                <th className="text-right px-3 py-2 font-bold text-muted-foreground">العدد</th>
                                <th className="text-right px-3 py-2 font-bold text-muted-foreground">المساحة الكلية (سم²)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {stats.cutDetails.map((cd, ci) => (
                                <tr key={ci} className="border-b border-border/30">
                                  <td className="px-3 py-2 text-muted-foreground">{ci + 1}</td>
                                  <td className="px-3 py-2 font-medium">{cd.wCm.toFixed(1)}</td>
                                  <td className="px-3 py-2 font-medium">{cd.hCm.toFixed(1)}</td>
                                  <td className="px-3 py-2">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">{cd.count}</span>
                                  </td>
                                  <td className="px-3 py-2 font-medium">{(cd.wCm * cd.hCm * cd.count).toFixed(1)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Cost Summary */}
              <div className="bg-card rounded-xl border border-border shadow-sm p-5">
                <h3 className="font-bold text-lg flex items-center gap-2 mb-4">
                  <FileText className="w-5 h-5 text-primary" /> ملخص التكلفة
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">بلاط عادي ({totalStats.fullTiles + totalStats.cutTiles} قطعة)</span>
                      <span className="font-bold">{((totalStats.fullArea + totalStats.cutArea) / 10000 * tile.pricePerM2).toFixed(2)} ريال</span>
                    </div>
                    {useDecor && totalStats.decorTiles > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">ألواح ديكور ({totalStats.decorTiles} قطعة)</span>
                        <span className="font-bold">{(totalStats.decorArea / 10000 * decor.pricePerM2).toFixed(2)} ريال</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-end">
                    <div className="bg-primary/5 px-6 py-3 rounded-xl text-center">
                      <div className="text-xs text-muted-foreground mb-1">التكلفة الإجمالية</div>
                      <div className="text-2xl font-black text-primary" data-testid="text-table-total-cost">{totalCost.toFixed(2)} ريال</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
