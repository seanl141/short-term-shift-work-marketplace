export interface UserProfile {
    uid: string;
    fullName: string;
    email: string;
    phone: string;
    createdAt: string;
}
export interface RegisterInput {
    fullName: string;
    email: string;
    phone: string;
    password: string;
}
export interface LoginInput {
    email: string;
    password: string;
}
//# sourceMappingURL=user.d.ts.map