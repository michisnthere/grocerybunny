import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Info,
  Minus,
  Pencil,
  Plus,
  ShoppingBasket,
  Trash2,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { EmptyState, SectionHeading } from "@/components/Bits";
import FoodIcon, { tintClass } from "@/components/FoodIcon";
import { CATEGORIES, INITIAL_LIST } from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { useSettings } from "@/lib/settings";
import { estimateBasket } from "@/lib/basket";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/grocery-list")({
  head: () => ({ meta: [{ title: "Grocery List — Grocery Bunny" }] }),
  component: GroceryListPage,
});

function GroceryListPage() {
  const { settings } = useSettings();
  const [items, setItems, loaded] = useStored("gb.list.v1", INITIAL_LIST);
  const [openCategories, setOpenCategories] = useState(CATEGORIES.map((category) => category.id));
  const [draft, setDraft] = useState("");
  const [draftCategory, setDraftCategory] = useState("produce");
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [status, setStatus] = useState("saved");

  useEffect(() => {
    if (!loaded) return;
    setStatus("saving");
    const timer = setTimeout(() => setStatus("saved"), 700);
    return () => clearTimeout(timer);
  }, [items, loaded]);

  const total = items.length;
  const checked = items.filter((item) => item.checked).length;
  const basketTotal = estimateBasket(items);

  const updateItem = (id, patch) =>
    setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const removeItem = (id) => setItems((previous) => previous.filter((item) => item.id !== id));

  const toggleCategory = (categoryId, next) =>
    setItems((previous) =>
      previous.map((item) => (item.category === categoryId ? { ...item, checked: next } : item)),
    );

  const toggleOpen = (categoryId) =>
    setOpenCategories((previous) =>
      previous.includes(categoryId)
        ? previous.filter((id) => id !== categoryId)
        : [...previous, categoryId],
    );

  const addItem = (event) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    setItems((previous) => [
      ...previous,
      {
        id: `c-${Date.now()}`,
        name,
        category: draftCategory,
        qty: 1,
        checked: false,
        custom: true,
      },
    ]);
    setDraft("");
    toast.success(`${name} added to your list`);
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditValue(item.name);
  };

  const saveEdit = (id) => {
    const name = editValue.trim();
    if (name) updateItem(id, { name });
    setEditingId(null);
  };

  const clearList = () => {
    setItems([]);
    toast.success("List cleared, ready for the next shop");
  };

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-accent text-lg text-moss">The household shop</p>
            <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
              Grocery list
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
              Everything the family needs this week, grouped the way the store is laid out. Check things off as
              they go in the cart.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 px-3.5 py-2">
            <ShoppingBasket className="h-4 w-4 text-moss" strokeWidth={1.9} />
            <span className="text-sm font-medium text-forest">
              {checked} of {total} items selected
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_0.55fr]">
        <div className="min-w-0 space-y-4">
          <form onSubmit={addItem} className="rounded-2xl border border-border/70 bg-card/80 p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Add your own grocery item..."
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3.5 text-sm text-forest placeholder:text-muted-foreground/80 focus:border-moss focus:outline-none focus:ring-2 focus:ring-sage/60"
              />
              <select
                value={draftCategory}
                onChange={(event) => setDraftCategory(event.target.value)}
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-forest focus:border-moss focus:outline-none"
                aria-label="Category"
              >
                {CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-forest px-4 text-sm font-semibold text-cream hover:bg-forest/90"
              >
                <Plus className="h-4 w-4" strokeWidth={2.4} /> Add item
              </button>
            </div>
          </form>

          {total === 0 ? (
            <EmptyState
              title="The basket is empty"
              description="Add a few groceries above, or bring a deal in from the weekly ads and the list will fill itself."
              action={
                <Link
                  to="/deals"
                  className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream"
                >
                  Browse weekly deals
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {CATEGORIES.map((category) => {
                const categoryItems = items.filter((item) => item.category === category.id);
                if (categoryItems.length === 0) return null;
                const done = categoryItems.filter((item) => item.checked).length;
                const all = done === categoryItems.length;
                const some = done > 0 && !all;
                const open = openCategories.includes(category.id);

                return (
                  <section key={category.id} className="overflow-hidden rounded-2xl border border-border/70 bg-card/80">
                    <div className="flex items-center gap-2.5 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCategory(category.id, !all)}
                        aria-label={all ? `Uncheck all ${category.label}` : `Check all ${category.label}`}
                        className={cn(
                          "grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors",
                          all
                            ? "border-forest bg-forest text-cream"
                            : some
                              ? "border-forest/60 bg-sage/60 text-forest"
                              : "border-moss/40 bg-background text-transparent hover:border-forest",
                        )}
                      >
                        {all ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        ) : some ? (
                          <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                        ) : (
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        )}
                      </button>
                      <span className={cn("grid h-9 w-9 place-items-center rounded-xl text-forest", tintClass(category.tint))}>
                        <FoodIcon name={category.icon} className="h-4 w-4" strokeWidth={1.7} />
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleOpen(category.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="truncate font-heading text-[0.95rem] font-semibold text-forest">
                          {category.label}
                        </span>
                        <span className="shrink-0 text-[0.7rem] text-muted-foreground">
                          {done}/{categoryItems.length}
                        </span>
                        <ChevronDown
                          className={cn(
                            "ml-auto h-4 w-4 shrink-0 text-moss transition-transform",
                            open && "rotate-180",
                          )}
                          strokeWidth={2}
                        />
                      </button>
                    </div>

                    {open && (
                      <div className="divide-y divide-border/60 border-t border-border/60">
                        {categoryItems.map((item) => (
                          <div key={item.id} className="flex items-center gap-2.5 px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => updateItem(item.id, { checked: !item.checked })}
                              aria-label={item.checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
                              className={cn(
                                "grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors",
                                item.checked
                                  ? "border-forest bg-forest text-cream"
                                  : "border-moss/40 bg-background text-transparent hover:border-forest",
                              )}
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                            </button>

                            <div className="min-w-0 flex-1">
                              {editingId === item.id ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    value={editValue}
                                    onChange={(event) => setEditValue(event.target.value)}
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") saveEdit(item.id);
                                      if (event.key === "Escape") setEditingId(null);
                                    }}
                                    autoFocus
                                    className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-sm text-forest focus:border-moss focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => saveEdit(item.id)}
                                    aria-label="Save item"
                                    className="grid h-7 w-7 place-items-center rounded-md bg-forest text-cream"
                                  >
                                    <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    aria-label="Cancel edit"
                                    className="grid h-7 w-7 place-items-center rounded-md bg-muted text-forest"
                                  >
                                    <X className="h-3.5 w-3.5" strokeWidth={2.4} />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span
                                    className={cn(
                                      "truncate text-sm",
                                      item.checked ? "text-muted-foreground line-through" : "text-forest",
                                    )}
                                  >
                                    {item.name}
                                  </span>
                                  {item.custom && (
                                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.58rem] uppercase tracking-wide text-muted-foreground">
                                      Custom
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-1 py-0.5">
                              <button
                                type="button"
                                onClick={() => updateItem(item.id, { qty: Math.max(1, item.qty - 1) })}
                                aria-label={`Reduce ${item.name}`}
                                className="grid h-6 w-6 place-items-center rounded-full text-forest hover:bg-sage/40"
                              >
                                <Minus className="h-3 w-3" strokeWidth={2.6} />
                              </button>
                              <span className="w-4 text-center text-xs font-semibold text-forest">{item.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateItem(item.id, { qty: item.qty + 1 })}
                                aria-label={`Add another ${item.name}`}
                                className="grid h-6 w-6 place-items-center rounded-full text-forest hover:bg-sage/40"
                              >
                                <Plus className="h-3 w-3" strokeWidth={2.6} />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              aria-label={`Edit ${item.name}`}
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-sage/40 hover:text-forest"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.9} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${item.name}`}
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-strawberry/25 hover:text-forest"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-3">
          <div className="rounded-2xl border border-border/70 bg-sage/25 p-4">
            <SectionHeading eyebrow="Overview" title="This week's basket" />
            <p className="mt-3 font-heading text-3xl font-semibold leading-none text-forest">
              {checked}
              <span className="text-base font-normal text-muted-foreground"> of {total}</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">items ticked off</p>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-cream/70">
              <div
                className="h-full rounded-full bg-forest transition-all"
                style={{ width: `${total ? Math.round((checked / total) * 100) : 0}%` }}
              />
            </div>

            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-forest/70">Estimated at sample prices</dt>
                <dd className="font-semibold text-forest">{money(basketTotal, settings.currency)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-forest/70">Custom items</dt>
                <dd className="font-semibold text-forest">{items.filter((item) => item.custom).length}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-forest/70">Categories</dt>
                <dd className="font-semibold text-forest">
                  {new Set(items.map((item) => item.category)).size}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-center gap-2 rounded-xl bg-card/70 px-3 py-2">
              {status === "saving" ? (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-carrot" />
                  <span className="text-xs text-muted-foreground">Saving your list...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-moss" strokeWidth={2.6} />
                  <span className="text-xs text-forest/70">Saved on this device</span>
                </>
              )}
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-moss" strokeWidth={2} />
              Prices and the basket estimate are sample data for the design.
            </p>
          </div>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-forest/25 bg-card/70 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-sage/30"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} /> Clear list
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-3xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-heading text-forest">Clear the whole list?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes all {total} items, including the ones you added yourself. It cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-full">Keep my list</AlertDialogCancel>
                <AlertDialogAction
                  onClick={clearList}
                  className="rounded-full bg-forest text-cream hover:bg-forest/90"
                >
                  Clear it
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <div className="rounded-2xl border border-border/70 bg-card/70 p-4">
            <p className="font-accent text-lg leading-none text-moss">Good to know</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Your list lives in this browser, so it stays after a refresh. Ticking a category header checks every
              item inside it.
            </p>
            <Link to="/compare" className="mt-2 inline-flex text-xs font-semibold text-moss hover:text-forest">
              Compare these prices
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}