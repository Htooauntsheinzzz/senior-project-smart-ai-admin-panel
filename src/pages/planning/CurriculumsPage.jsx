import PlanningPageFrame from './PlanningPageFrame'
import CurriculumsContent from '../../components/planning/CurriculumsContent'

export default function CurriculumsPage() {
  return <PlanningPageFrame render={onDrawerChange => <CurriculumsContent onDrawerChange={onDrawerChange} />} />
}
