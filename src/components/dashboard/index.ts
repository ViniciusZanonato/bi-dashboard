/**
 * Dashboard Component Library
 * Standardized components following .amf-scope design system
 */

export { FilterButton, type FilterButtonProps } from './FilterButton'
export { FilterSelect, type FilterSelectProps, type FilterSelectOption } from './FilterSelect'
export { FilterPanel, type FilterPanelProps } from './FilterPanel'
export { DashboardFilterBar, type DashboardFilterBarProps, type DashboardFilterGroup } from './DashboardFilterBar'
export { FormInput, type FormInputProps } from './FormInput'
export { DashboardKPICard, type DashboardKPICardProps } from './DashboardKPICard'
export { Badge, type BadgeProps } from './Badge'

/**
 * Usage Example:
 * 
 * import { FilterButton, FormInput, Badge } from '@/components/dashboard'
 * 
 * function MyDashboard() {
 *   return (
 *     <>
 *       <FilterButton label="Filtro" icon="🔍" isActive={false} />
 *       <FormInput label="Email" type="email" placeholder="user@example.com" />
 *       <Badge label="Success" variant="pos" />
 *     </>
 *   )
 * }
 */