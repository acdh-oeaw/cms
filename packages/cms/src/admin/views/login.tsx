import { LogIn } from "lucide-react";
import type { ReactNode } from "react";

import { buttonStyles } from "../components/ui/button.tsx";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "../components/ui/card.tsx";
import { Note } from "../components/ui/note.tsx";
import type { Brand } from "../options.ts";

export interface LoginViewProps {
	brand: Brand;
	/** Where to start signing in. */
	href: string;
	providerLabel: string;
	error?: string;
}

export function LoginView(props: LoginViewProps): ReactNode {
	const { brand, href, providerLabel, error } = props;

	return (
		<Card className="cms:mx-auto cms:mt-16 cms:max-w-sm">
			{brand.logo != null && <img src={brand.logo} alt="" className="cms:mx-6 cms:size-8" />}
			<CardHeader>
				<CardTitle>Sign in to {brand.name}</CardTitle>
				<CardDescription>Edit the website's content, and manage its media.</CardDescription>
			</CardHeader>
			<CardContent className="cms:flex cms:flex-col cms:gap-4">
				{error != null && (
					<Note intent="danger" role="alert">
						{error}
					</Note>
				)}
				<a href={href} className={buttonStyles({ className: "cms:w-full" })}>
					<LogIn aria-hidden="true" />
					Sign in with {providerLabel}
				</a>
			</CardContent>
		</Card>
	);
}
