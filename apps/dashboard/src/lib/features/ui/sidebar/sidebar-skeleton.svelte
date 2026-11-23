<div class="ui:bg-sidebar ui:border-sidebar-border hidden h-svh w-64 shrink-0 flex-col gap-2 border-e p-3 md:flex">
  <div class="flex items-center gap-3 p-1.5">
    <div class="ui:bg-sidebar-accent size-9 rounded-lg"></div>
    <div class="flex flex-1 flex-col gap-1.5">
      <div class="ui:bg-sidebar-accent h-3.5 w-24 animate-pulse rounded"></div>
      <div class="ui:bg-sidebar-accent h-2.5 w-16 animate-pulse rounded"></div>
    </div>
  </div>

  <div class="mt-4 flex flex-col gap-1">
    {#each Array(7) as _, index (index)}
      <div class="flex items-center gap-3 rounded-md px-2.5 py-2">
        <div class="ui:bg-sidebar-accent size-4 animate-pulse rounded"></div>
        <div class="ui:bg-sidebar-accent h-3 flex-1 animate-pulse rounded"></div>
      </div>
    {/each}
  </div>

  <div class="flex-1"></div>

  <div class="flex items-center gap-3 p-2">
    <div class="ui:bg-sidebar-accent size-8 animate-pulse rounded-full"></div>
    <div class="flex flex-1 flex-col gap-1.5">
      <div class="ui:bg-sidebar-accent h-3 w-24 animate-pulse rounded"></div>
      <div class="ui:bg-sidebar-accent h-2.5 w-16 animate-pulse rounded"></div>
    </div>
  </div>
</div>
