/** رصيد ملوّن: مستحق للمورد بالأحمر، ومدفوع مقدماً بالأخضر */
export function Balance({ value, text }: { value: number; text: string }) {
  const color = value > 0 ? "text-red-700" : value < 0 ? "text-green-700" : "text-stone-500";
  return (
    <span dir="ltr" className={`font-semibold ${color}`}>
      {text}
    </span>
  );
}
