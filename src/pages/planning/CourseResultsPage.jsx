import PlanningPageFrame from './PlanningPageFrame'
import CourseResultsContent from '../../components/planning/CourseResultsContent'

export default function CourseResultsPage() {
  return <PlanningPageFrame render={onDrawerChange => <CourseResultsContent onDrawerChange={onDrawerChange} />} />
}
