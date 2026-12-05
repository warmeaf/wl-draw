/**
 * Plugin validation and semantic-version comparison.
 *
 * Pure functions: they never touch registry state, so every rule about "what
 * makes a plugin valid" lives in one place. Invalid version parts are rejected
 * instead of being coerced to 0 (NaN || 0 used to pass validation silently).
 */

import type { PluginMetadata, ToolPlugin } from './types'

export const CORE_VERSION = '1.0.0'

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

/** Numeric, non-negative version parts; null when the string is not a version. */
export function parseVersion(version: string): number[] | null {
  if (!version || version.trim() === '') return null
  const parts = version.split('.').map((part) => Number(part))
  if (parts.length === 0 || parts.some((part) => !Number.isFinite(part) || part < 0)) {
    return null
  }
  return parts
}

export function isValidVersion(version: string): boolean {
  return parseVersion(version) !== null
}

export function compareVersions(v1: string, v2: string): number {
  const parts1 = parseVersion(v1)
  const parts2 = parseVersion(v2)
  if (!parts1 || !parts2) {
    throw new Error(`Invalid version string: "${!parts1 ? v1 : v2}"`)
  }
  const maxLength = Math.max(parts1.length, parts2.length)
  for (let i = 0; i < maxLength; i++) {
    const p1 = parts1[i] ?? 0
    const p2 = parts2[i] ?? 0
    if (p1 > p2) return 1
    if (p1 < p2) return -1
  }
  return 0
}

function validateMetadata(
  metadata: PluginMetadata | undefined,
  hasDependency: (id: string) => boolean,
  errors: string[]
): void {
  if (!metadata) {
    errors.push(
      'Plugin metadata is required. The metadata object must contain at least a version field.'
    )
    return
  }

  if (!metadata.version || metadata.version.trim() === '') {
    errors.push(
      'Plugin metadata.version is required. Use semantic versioning format (e.g., "1.0.0").'
    )
  } else if (!isValidVersion(metadata.version)) {
    errors.push(
      `Plugin metadata.version "${metadata.version}" is not a valid version (expected numeric dot-separated parts).`
    )
  }

  if (metadata.minCoreVersion) {
    if (!isValidVersion(metadata.minCoreVersion)) {
      errors.push(
        `Plugin metadata.minCoreVersion "${metadata.minCoreVersion}" is not a valid version.`
      )
    } else if (compareVersions(metadata.minCoreVersion, CORE_VERSION) > 0) {
      errors.push(
        `Plugin requires core version ${metadata.minCoreVersion} or higher, but current version is ${CORE_VERSION}. Please update the application or use a compatible plugin version.`
      )
    }
  }

  for (const depId of metadata.dependencies ?? []) {
    if (!hasDependency(depId)) {
      errors.push(
        `Plugin dependency "${depId}" is not registered. Ensure the dependency plugin is registered before this plugin.`
      )
    }
  }
}

export function validatePlugin(
  plugin: ToolPlugin,
  hasDependency: (id: string) => boolean
): ValidationResult {
  const errors: string[] = []

  if (!plugin.id || plugin.id.trim() === '') {
    errors.push(
      'Plugin id is required. The id must be a non-empty string that uniquely identifies the plugin.'
    )
  }
  if (!plugin.name || plugin.name.trim() === '') {
    errors.push(
      'Plugin name is required. The name should be a human-readable string describing the plugin.'
    )
  }
  if (!plugin.type || plugin.type.trim() === '') {
    errors.push(
      'Plugin type is required. The type should match the tool type used in the application.'
    )
  }

  validateMetadata(plugin.metadata, hasDependency, errors)

  if (!plugin.createTool || typeof plugin.createTool !== 'function') {
    errors.push(
      'Plugin createTool function is required. This function should create and return a ToolInstance.'
    )
  }

  return { valid: errors.length === 0, errors }
}
