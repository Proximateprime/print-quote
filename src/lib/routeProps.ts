/** preact-router injects these onto routed components; declared explicitly so TSX typechecks. */
export interface RouteProps {
  path?: string
  default?: boolean
}
