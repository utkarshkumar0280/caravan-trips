import { Info } from 'lucide-react'
import { ExportMenu } from '../components/ExportMenu'
import { BudgetPanel } from '../components/expenses/BudgetPanel'
import { ExpensesView } from '../components/expenses/ExpensesView'
import { DemoMoneyBook } from '../components/expenses/MoneyBook'
import { Badge, Card, SectionHeader } from '../components/ui/Card'
import { trip } from '../store/useTripStore'

/** The demo trip's expenses. Your own trips use the same screens, in `trip/TripExpenses.tsx`. */
export function Expenses() {
  return (
    <DemoMoneyBook>
      <ExpensesView
        actions={<ExportMenu scope="expenses" />}
        beforeChart={<BudgetPanel />}
        afterChart={<HiddenCosts />}
      />
    </DemoMoneyBook>
  )
}

function HiddenCosts() {
  return (
    <Card className="p-5">
      <SectionHeader
        icon={<Info size={18} />}
        title="Costs people forget"
        subtitle="None of these are in the estimates above."
      />
      <ul className="space-y-2">
        {trip.hiddenCosts.map((cost) => (
          <li key={cost} className="flex gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-bonfire-500" />
            {cost}
          </li>
        ))}
      </ul>
      <Badge tone="amber" className="mt-3">
        Verify every price before you book
      </Badge>
    </Card>
  )
}
