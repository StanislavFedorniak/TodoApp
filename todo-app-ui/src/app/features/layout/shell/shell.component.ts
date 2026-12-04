import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CategoryStore } from '../../../core/stores/category.store';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  providers: [CategoryStore],
  templateUrl: './shell.component.html'
})
export class ShellComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly categoryStore = inject(CategoryStore);

  protected readonly categoryLoadError = this.categoryStore.loadError;

  ngOnInit(): void {
    this.categoryStore.load();
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
