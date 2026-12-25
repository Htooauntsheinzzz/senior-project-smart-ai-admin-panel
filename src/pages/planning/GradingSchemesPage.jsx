import PlanningPageFrame from './PlanningPageFrame'
import GradingSchemesContent from '../../components/planning/GradingSchemesContent'

export default function GradingSchemesPage() {
  return <PlanningPageFrame render={onDrawerChange => <GradingSchemesContent onDrawerChange={onDrawerChange} />} />
}
