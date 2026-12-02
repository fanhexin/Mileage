using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[ComImport]
[Guid("8FA0889C-5973-4FC9-970B-EC15C925D0CE")]
[CompilerGenerated]
[TypeIdentifier]
public interface ITXTRecord
{
	virtual void _VtblGap1_4();

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(5)]
	uint GetCount();

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(6)]
	[return: MarshalAs(UnmanagedType.BStr)]
	string GetKeyAtIndex([In] uint index);

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(7)]
	[return: MarshalAs(UnmanagedType.Struct)]
	object GetValueAtIndex([In] uint index);
}
