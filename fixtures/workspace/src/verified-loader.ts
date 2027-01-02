/** Called only after the TEST file owner verifies and materializes an installed package. */
export const importVerifiedWorkspaceFile = (url: string): Promise<unknown> => import(url)
